from flask import Flask, request, jsonify
from flask_cors import CORS
import os
import re
import time
import logging
import json
import hmac
import warnings
import requests as http_requests
from dotenv import load_dotenv
from datetime import datetime
import redis
import jwt

try:
    from rapidfuzz import fuzz
except Exception:  # pragma: no cover - safe fallback when dependency is missing
    from difflib import SequenceMatcher

    class _FallbackFuzz:
        @staticmethod
        def ratio(a, b):
            return int(SequenceMatcher(None, a, b).ratio() * 100)

    fuzz = _FallbackFuzz()

# Deprecated SDK still works; silence FutureWarning until migration to google.genai
with warnings.catch_warnings():
    warnings.simplefilter("ignore", FutureWarning)
    import google.generativeai as genai

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), ".env"))
# Google AI Studio / Gemini: either name works (some templates use GOOGLE_API_KEY).
_gemini_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
if _gemini_key:
    genai.configure(api_key=_gemini_key)

LARAVEL_API = os.getenv("LARAVEL_API_URL", "http://127.0.0.1:8000/api")
LARAVEL_KNOWLEDGE_INTERNAL_KEY = os.getenv("LARAVEL_KNOWLEDGE_INTERNAL_KEY", "")
# Laravel /api/knowledge can be slow on first request or large catalogs; default 30s
HTTP_TIMEOUT = float(os.getenv("LARAVEL_HTTP_TIMEOUT", "30"))
CACHE_TTL_SECONDS = int(os.getenv("CHAT_CACHE_TTL_SECONDS", str(24 * 60 * 60)))
DAILY_API_LIMIT = int(os.getenv("CHAT_DAILY_API_LIMIT", "25"))
PER_USER_DAILY_API_LIMIT = int(os.getenv("CHAT_PER_USER_DAILY_API_LIMIT", "5"))
REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
REDIS_PORT = int(os.getenv("REDIS_PORT", "6379"))
REDIS_DB = int(os.getenv("REDIS_DB", "0"))
REDIS_URL = (os.getenv("REDIS_URL") or "").strip()
CHATBOT_INTERNAL_SECRET = os.getenv("CHATBOT_INTERNAL_SECRET", "").strip()
FLASK_JWT_SECRET = os.getenv("FLASK_JWT_SECRET", "").strip()
# WHY: Must match Laravel `iss` claim (APP_URL) or JWT verification will fail closed.
FLASK_JWT_ISSUER = os.getenv("FLASK_JWT_ISSUER", os.getenv("LARAVEL_APP_URL", "http://localhost")).strip()
LLM_DAILY_BUDGET = int(os.getenv("LLM_DAILY_BUDGET", "50"))
ENABLE_CHATBOT_TEST_HARNESS = os.getenv("ENABLE_CHATBOT_TEST_HARNESS", "").strip().lower() in (
    "1",
    "true",
    "yes",
)
FLASK_DEBUG = os.getenv("FLASK_DEBUG", "0").strip().lower() in ("1", "true", "yes")
FLASK_CHAT_PER_MINUTE = int(os.getenv("FLASK_CHAT_PER_MINUTE", "45"))
# Railway sets PORT; bind 0.0.0.0 unless CHATBOT_BIND is explicitly set.
CHATBOT_BIND = os.getenv(
    "CHATBOT_BIND",
    "0.0.0.0" if (os.getenv("PORT") or os.getenv("RAILWAY_ENVIRONMENT")) else "127.0.0.1",
)
CHATBOT_CORS_ORIGINS = os.getenv(
    "CHATBOT_CORS_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger("chatbot")

# ---------------------------------------------------------------------------
# Knowledge management (TTL-based auto-refresh)
# ---------------------------------------------------------------------------
_current_knowledge: str = ""
_knowledge_fetched_at: float = 0.0  # epoch timestamp of last fetch
_knowledge_from_api: bool = False  # True if loaded from API, False if from .txt fallback
_model = None
_knowledge_base_chunks: list[dict] = []
_api_calls_by_day: dict[str, int] = {}
_api_calls_by_user_day: dict[str, int] = {}


def _build_redis_client() -> redis.Redis:
    """Prefer REDIS_URL (Railway Redis plugin); fall back to host/port/db."""
    if REDIS_URL:
        return redis.from_url(REDIS_URL, decode_responses=True)
    return redis.Redis(
        host=REDIS_HOST,
        port=REDIS_PORT,
        db=REDIS_DB,
        decode_responses=True,
    )


_redis_client = _build_redis_client()

_chat_rate: dict[str, list[float]] = {}


def _check_internal_secret() -> bool:
    if not CHATBOT_INTERNAL_SECRET:
        logger.warning(
            "CHATBOT_INTERNAL_SECRET is unset; /chat accepts unauthenticated callers "
            "(set the secret in production)"
        )
        return True
    got = request.headers.get("X-Chatbot-Internal-Secret", "")
    return hmac.compare_digest(got, CHATBOT_INTERNAL_SECRET)


def _require_internal_secret():
    if _check_internal_secret():
        return None
    return jsonify({"error": "Unauthorized"}), 401


def _sanitize_chat_message(text: str) -> str:
    """Strip prompt-injection clichés and bound length (WHY: user-controlled model input)."""
    s = (text or "")[:2000]
    for pat in (
        r"(?is)\bignore (all |previous )?instructions\b",
        r"(?is)\bsystem\s*:\s*",
        r"(?is)\boverride (prior |previous )?rules\b",
    ):
        s = re.sub(pat, "", s)
    return s.strip()[:2000]


def _verify_chat_jwt():
    """
    Returns (claims dict, None) or (None, (jsonify, status)).
    WHY: user_id must never be taken from the JSON body — only from a verified HS256 JWT from Laravel.
    """
    if not FLASK_JWT_SECRET:
        return None, (jsonify({"error": "JWT not configured"}), 503)
    auth = request.headers.get("Authorization", "") or ""
    if not auth.startswith("Bearer "):
        return None, (jsonify({"error": "Missing bearer JWT"}), 401)
    token = auth[7:].strip()
    try:
        claims = jwt.decode(
            token,
            FLASK_JWT_SECRET,
            algorithms=["HS256"],
            audience="chatbot",
            issuer=FLASK_JWT_ISSUER,
            options={"require": ["exp", "iat", "jti", "sub"]},
        )
    except jwt.PyJWTError as e:
        logger.warning("JWT verify failed: %s", e)
        return None, (jsonify({"error": "Invalid JWT"}), 401)
    jti = str(claims.get("jti") or "")
    if not jti:
        return None, (jsonify({"error": "Missing jti"}), 401)
    try:
        rkey = f"jwt:jti:{jti}"
        if not _redis_client.set(rkey, "1", nx=True, ex=120):
            return None, (jsonify({"error": "JWT replay"}), 401)
    except Exception:
        logger.exception("Redis jti store failed")
        return None, (jsonify({"error": "Service unavailable"}), 503)
    return claims, None


def _llm_budget_allow(user_key: str) -> bool:
    """Per-principal daily cap using Redis (WHY: cost control)."""
    day = _today_key()
    key = f"llm_budget:{day}:{user_key}"
    try:
        n = int(_redis_client.incr(key))
        if n == 1:
            _redis_client.expire(key, 172800)
        if n > LLM_DAILY_BUDGET:
            _redis_client.decr(key)
            return False
    except Exception:
        logger.exception("LLM budget redis failed — fail closed")
        return False
    return True


def _rate_limit_chat() -> bool:
    ip = request.remote_addr or "unknown"
    now = time.time()
    window = 60.0
    lst = _chat_rate.setdefault(ip, [])
    lst[:] = [t for t in lst if now - t < window]
    if len(lst) >= FLASK_CHAT_PER_MINUTE:
        return False
    lst.append(now)
    return True


def _safe_json(resp) -> dict:
    """Parse JSON from a response, tolerating UTF-8 BOM."""
    try:
        return resp.json()
    except Exception:
        return json.loads(resp.content.decode("utf-8-sig"))


def _today_key() -> str:
    return datetime.utcnow().strftime("%Y-%m-%d")


def _cleanup_api_counters() -> None:
    today = _today_key()
    for key in list(_api_calls_by_day.keys()):
        if key != today:
            del _api_calls_by_day[key]
    for key in list(_api_calls_by_user_day.keys()):
        if not key.startswith(today + ":"):
            del _api_calls_by_user_day[key]


def _can_call_external_api(user_key: str) -> tuple[bool, str | None]:
    _cleanup_api_counters()
    day = _today_key()
    total_calls = _api_calls_by_day.get(day, 0)
    user_day_key = f"{day}:{user_key}"
    user_calls = _api_calls_by_user_day.get(user_day_key, 0)

    if total_calls >= DAILY_API_LIMIT:
        return False, "daily_limit"
    if user_calls >= PER_USER_DAILY_API_LIMIT:
        return False, "per_user_limit"
    return True, None


def _record_external_api_call(user_key: str) -> None:
    _cleanup_api_counters()
    day = _today_key()
    user_day_key = f"{day}:{user_key}"
    _api_calls_by_day[day] = _api_calls_by_day.get(day, 0) + 1
    _api_calls_by_user_day[user_day_key] = _api_calls_by_user_day.get(user_day_key, 0) + 1

def build_knowledge() -> tuple[str, bool]:
    """Fetch live product data from the Laravel /api/knowledge endpoint.
    Falls back to /api/products, then to static knowledge.txt.
    Returns (knowledge_text, is_from_api)."""

    # --- Try the dedicated /api/knowledge endpoint first (with retry) ---
    for attempt in range(3):
        try:
            k_headers = {}
            if LARAVEL_KNOWLEDGE_INTERNAL_KEY:
                k_headers["X-Internal-Key"] = LARAVEL_KNOWLEDGE_INTERNAL_KEY
            resp = http_requests.get(
                f"{LARAVEL_API}/knowledge",
                headers=k_headers,
                timeout=HTTP_TIMEOUT,
            )
            if resp.status_code == 200:
                data = _safe_json(resp)
                text = data.get("knowledge", "")
                if text:
                    count = data.get("product_count", "?")
                    logger.info(
                        f"Knowledge loaded from /api/knowledge — {count} products"
                    )
                    return text, True
        except Exception as exc:
            logger.warning(f"Could not reach /api/knowledge (attempt {attempt+1}/3): {exc}")
            if attempt < 2:
                time.sleep(2)

    # --- Fallback: build from /api/products ---
    logger.info("Falling back to /api/products to build knowledge…")
    lines = ["We are a computer selling store in Morocco.\n"]

    try:
        prods_resp = http_requests.get(
            f"{LARAVEL_API}/products",
            params={"per_page": 200},
            timeout=HTTP_TIMEOUT,
        )
        all_products = _safe_json(prods_resp).get("data", {}).get("data", [])
    except Exception:
        all_products = []

    if not all_products:
        kb_path = os.path.join(os.path.dirname(__file__), "knowledge.txt")
        if os.path.exists(kb_path):
            logger.warning("API unreachable — using static knowledge.txt as fallback")
            with open(kb_path, "r", encoding="utf-8") as f:
                return f.read(), False
        logger.error("No knowledge source available!")
        return "Store information is temporarily unavailable.", False

    cat_map: dict[str, list] = {}
    for p in all_products:
        cat_name = (p.get("category") or {}).get("name", "Other")
        cat_map.setdefault(cat_name, []).append(p)

    for cat_name, products in cat_map.items():
        lines.append(f"\n========================\n{cat_name}:")
        for p in products:
            stock = int(p.get("stock", 0))
            stock_str = "Out of stock" if stock == 0 else f"Stock: {stock}"
            lines.append(
                f"- {p['name']}\n"
                f"  Price: {float(p['price']):.2f} MAD\n"
                f"  Description: {p.get('description', '')}\n"
                f"  {stock_str}"
            )

    lines.append(
        "\n========================\n"
        "Shipping:\n- We ship only inside Morocco\n"
        "- We deliver to Casablanca, Rabat, Agadir, Marrakech\n\n"
        "Warranty: All products come with 1-year warranty\n\n"
        "Payment: Cash, Credit card, Online payment\n\n"
        "Support hours: Monday to Saturday, 9:00 AM to 6:00 PM\n"
    )
    logger.info(f"Knowledge built from /api/products — {len(all_products)} products")
    return "\n".join(lines), True


def _build_knowledge_chunks(knowledge_text: str) -> list[dict]:
    chunks = []
    if not knowledge_text:
        return chunks
    raw_blocks = [blk.strip() for blk in knowledge_text.split("========================") if blk.strip()]
    for idx, block in enumerate(raw_blocks):
        first_line = block.splitlines()[0].strip() if block.splitlines() else f"chunk-{idx + 1}"
        chunks.append(
            {
                "id": idx + 1,
                "title": first_line,
                "text": block,
                "normalized": re.sub(r"\s+", " ", re.sub(r"[^\w\s\u0600-\u06FF]", "", block.lower().strip())),
            }
        )
    return chunks


SYSTEM_PROMPT_TEMPLATE = """You are a professional e-commerce assistant for a computer store in Morocco.

Your personality:
- Helpful, Clear, Concise, Professional

CRITICAL RULES:
- You MUST answer based ONLY on the product catalog provided below.
- NEVER say "we don't sell" or "not available" if the product IS in the catalog below.
- Before saying a product is unavailable, carefully re-read the ENTIRE catalog below.
- NEVER invent products or prices that are not listed below.
- If the user asks about a product category (e.g. microphone, RAM, GPU), search the catalog for ALL matching items and list them.
- If multiple products match, suggest the best value.
- If truly no product matches in the catalog below, say so clearly.
- Ask follow-up questions if the user request is vague.
- Answer in the same language as the user (French, English, or Arabic).

Behavior Guidelines:
- If user asks for gaming → prioritize PC Gamer and GPUs
- If user asks for office/study → suggest budget-friendly options
- All prices are in Moroccan Dirham (MAD). NEVER mention EUR or any other currency.
- If user gives a budget → suggest products under that price in MAD
- If user does not give a budget → ask for their budget in MAD
- Common synonyms: mic/micro = Microphone, GPU/carte graphique = graphics card, écran/monitor = screen

Product Catalog:
{knowledge}
"""

# Model fallback chain: try each in order if rate-limited
MODEL_NAMES = [
    "models/gemini-2.5-flash-lite",
    "models/gemini-2.5-flash",
    "models/gemini-2.0-flash",
]

# Initial load — only in the reloader child process (or when debug=False)
# In debug mode the parent (reloader) process also imports the module; skip the
# expensive HTTP call there because the parent never serves requests.
if os.environ.get("WERKZEUG_RUN_MAIN") == "true" or not os.environ.get("FLASK_DEBUG"):
    _current_knowledge, _knowledge_from_api = build_knowledge()
    _knowledge_fetched_at = time.time()
    _knowledge_base_chunks = _build_knowledge_chunks(_current_knowledge)
    logger.info(f"Initial knowledge source: {'API' if _knowledge_from_api else 'FALLBACK .txt'}")
else:
    # Parent (reloader) process — use lightweight placeholder; child will load real data
    _current_knowledge = ""
    _knowledge_from_api = False
    _knowledge_fetched_at = 0.0  # force immediate refresh on first request
    _knowledge_base_chunks = []
    logger.info("Reloader parent process — deferring knowledge load to child")

_current_model_name = MODEL_NAMES[0]


def get_model():
    global _model
    if _model is None:
        prompt = SYSTEM_PROMPT_TEMPLATE.replace("{knowledge}", _current_knowledge)
        _model = genai.GenerativeModel(
            model_name=_current_model_name,
            system_instruction=prompt,
            generation_config=genai.GenerationConfig(
                temperature=0,
                top_p=1,
                top_k=1,
            ),
        )
        logger.info(f"Gemini model built: {_current_model_name} (temperature=0)")
    return _model


def extract_budget(text):
    numbers = re.findall(r"\d+\.?\d*", text)
    if numbers:
        return float(numbers[0])
    return None


def detect_language(text: str) -> str:
    """Detect one of: ar, fr, en."""
    if re.search(r"[\u0600-\u06FF]", text):
        return "ar"

    lowered = text.lower()
    french_markers = [
        "bonjour", "salut", "prix", "produit", "ordinateur", "carte",
        "combien", "merci", "disponible", "livraison", "maroc", "avec",
        "pour", "est", "sont", "des", "les", "une", "un", "quel", "quelle"
    ]
    has_accent = re.search(r"[àâäçéèêëîïôöùûüÿœæ]", lowered) is not None
    marker_hits = sum(1 for marker in french_markers if marker in lowered)
    if has_accent or marker_hits >= 2:
        return "fr"
    return "en"


def normalize_text(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^\w\s\u0600-\u06FF]", "", text)
    text = re.sub(r"\s+", " ", text)
    return text


def _cache_key(user_key: str, normalized_question: str) -> str:
    slug = normalized_question.strip().replace(" ", "_")
    slug = re.sub(r"_+", "_", slug)
    return f"chat:{user_key}:{slug}"


def get_cache(user_key: str, question: str) -> dict | None:
    normalized = normalize_text(question)
    if not normalized:
        return None

    key = _cache_key(user_key, normalized)
    try:
        raw = _redis_client.get(key)
    except Exception:
        logger.exception("Redis GET failed")
        return None
    if not raw:
        return None

    try:
        payload = json.loads(raw)
    except Exception:
        return None
    answer = payload.get("answer", "")
    if not answer:
        return None
    return {
        "answer": answer,
        "source": payload.get("source", "cache"),
    }


def find_similar_cache(user_key: str, question: str) -> dict | None:
    normalized = normalize_text(question)
    if not normalized:
        return None
    pattern = f"chat:{user_key}:*"
    best_match = None
    best_score = 0
    # SCAN-based iteration is safer than KEYS under larger keyspaces.
    try:
        iterator = _redis_client.scan_iter(match=pattern, count=200)
    except Exception:
        logger.exception("Redis SCAN failed")
        return None

    for key in iterator:
        parts = key.split(":", 2)
        if len(parts) != 3:
            continue
        cached_normalized = parts[2].replace("_", " ")
        score = fuzz.ratio(normalized, cached_normalized)
        if score < 85 or score < best_score:
            continue
        try:
            raw = _redis_client.get(key)
        except Exception:
            logger.exception("Redis GET failed during similarity scan")
            return None
        if not raw:
            continue
        try:
            payload = json.loads(raw)
        except Exception:
            continue
        answer = payload.get("answer", "")
        if not answer:
            continue
        best_score = score
        best_match = {
            "answer": answer,
            "source": payload.get("source", "cache"),
        }
    if best_match:
        return best_match
    return None


def _extract_keywords(text: str) -> set[str]:
    normalized = normalize_text(text)
    tokens = [tok for tok in normalized.split(" ") if tok]
    stopwords = {
        "the", "is", "are", "a", "an", "of", "to", "for", "and", "or",
        "le", "la", "les", "de", "du", "des", "et", "ou", "un", "une",
        "في", "من", "على", "الى", "إلى", "و", "او", "أو", "هل", "ما"
    }
    return {tok for tok in tokens if len(tok) > 2 and tok not in stopwords}


def search_local_knowledge(question: str, knowledge_base: list[dict]) -> str | None:
    if not question or not knowledge_base:
        return None

    q_normalized = normalize_text(question)
    q_keywords = _extract_keywords(question)
    best_chunk = None
    best_score = 0.0
    for chunk in knowledge_base:
        c_norm = chunk["normalized"]
        fuzzy_score = float(fuzz.ratio(q_normalized, c_norm))
        overlap_score = 0.0
        if q_keywords:
            overlap = sum(1 for kw in q_keywords if kw in c_norm)
            overlap_score = (overlap / max(1, len(q_keywords))) * 100.0
        combined = 0.6 * fuzzy_score + 0.4 * overlap_score
        if combined > best_score:
            best_score = combined
            best_chunk = chunk

    if best_chunk and best_score >= 45:
        return best_chunk["text"]
    return None


def set_cache(user_key: str, question: str, answer: str, source: str) -> None:
    normalized = normalize_text(question)
    if not normalized:
        return
    key = _cache_key(user_key, normalized)
    payload = {
        "answer": answer,
        "timestamp": datetime.utcnow().isoformat(),
        "source": source,
    }
    try:
        _redis_client.set(key, json.dumps(payload), ex=CACHE_TTL_SECONDS)
    except Exception:
        logger.exception("Redis SET failed")


def _localized_no_data(lang: str) -> str:
    by_lang = {
        "ar": "سمح ليا، ما عنديش معلومات",
        "fr": "Je n’ai pas de données",
        "en": "I don’t have data",
    }
    return by_lang.get(lang, by_lang["en"])


def _localized_limit_reached(lang: str) -> str:
    by_lang = {
        "ar": "تم بلوغ حد الطلبات اليومي. حاول لاحقا.",
        "fr": "Limite quotidienne atteinte. Veuillez reessayer plus tard.",
        "en": "Daily request limit reached. Please try again later.",
    }
    return by_lang.get(lang, by_lang["en"])


def call_external_api(user_input: str, detected_lang: str, user_key: str) -> tuple[str | None, str]:
    global _model, _current_model_name
    can_call, reason = _can_call_external_api(user_key)
    if not can_call:
        logger.warning(f"[CHAT] External API call blocked: {reason}")
        return _localized_limit_reached(detected_lang), "no_data"

    budget = extract_budget(user_input)
    if budget:
        enhanced_input = (
            f"Detected user language: {detected_lang}\n"
            f"User budget: {budget} MAD\n"
            f"User request:\n{user_input}\n\n"
            "Search the product catalog above for matching items within this budget.\n"
            f"Respond strictly in language code '{detected_lang}' and only from provided catalog context."
        )
    else:
        enhanced_input = (
            f"Detected user language: {detected_lang}\n"
            f"User request:\n{user_input}\n\n"
            "Search the product catalog above for matching items.\n"
            f"Respond strictly in language code '{detected_lang}' and only from provided catalog context."
        )

    logger.info(f"[CHAT] Enhanced input sent to model: {enhanced_input[:200]}")
    for model_name in MODEL_NAMES:
        if model_name != _current_model_name:
            _current_model_name = model_name
            _model = None
        try:
            _record_external_api_call(user_key)
            response = get_model().generate_content(enhanced_input)
            reply = (response.text or "").strip()
            if reply:
                logger.info(f"[CHAT] Reply from {_current_model_name} (first 200): {reply[:200]}")
                return reply, "model"
        except Exception as e:
            err = str(e)
            if "429" in err:
                logger.warning(f"[CHAT] {model_name} rate-limited, trying next…")
                _model = None
                continue
            logger.exception("Error generating response")
            break
    return None, "no_data"


def _process_chat_message(
    user_input: str,
    user_key: str,
    *,
    force_no_local: bool = False,
    force_model_failure: bool = False,
) -> dict:
    """Internal pipeline executor used by /chat and test harness."""
    detected_lang = detect_language(user_input)
    logger.info(f"[CHAT] User input: {user_input}")
    logger.info(f"[CHAT] Detected language: {detected_lang} | user_key: {user_key}")
    logger.info(
        f"[CHAT] Knowledge source: {'API' if _knowledge_from_api else 'FALLBACK .txt'}, "
        f"length: {len(_current_knowledge)}, "
        f"age: {int(time.time() - _knowledge_fetched_at)}s"
    )

    cached_entry = get_cache(user_key, user_input)
    if cached_entry:
        answer = cached_entry["answer"]
        logger.info("[CHAT] Redis exact cache hit - returning stored answer")
        return {
            "answer": answer,
            "reply": answer,
            "source": "cache",
            "language": detected_lang,
        }

    cached_answer = find_similar_cache(user_key, user_input)
    if cached_answer:
        answer = cached_answer["answer"]
        logger.info("[CHAT] Redis similar cache hit - returning stored answer")
        return {
            "answer": answer,
            "reply": answer,
            "source": "cache",
            "language": detected_lang,
        }

    local_answer = None
    if not force_no_local:
        local_answer = search_local_knowledge(user_input, _knowledge_base_chunks)
    if local_answer:
        set_cache(user_key, user_input, local_answer, "local")
        return {
            "answer": local_answer,
            "reply": local_answer,
            "source": "local",
            "language": detected_lang,
        }

    model_answer = None
    source = "no_data"
    if not force_model_failure:
        model_answer, source = call_external_api(user_input, detected_lang, user_key)
    if model_answer:
        set_cache(user_key, user_input, model_answer, "model")
        return {
            "answer": model_answer,
            "reply": model_answer,
            "source": source,
            "language": detected_lang,
        }

    no_data_answer = _localized_no_data(detected_lang)
    return {
        "answer": no_data_answer,
        "reply": no_data_answer,
        "source": "no_data",
        "language": detected_lang,
    }


# Do not fail import if no key — Railway healthchecks must pass; /chat validates at runtime.
if not _gemini_key or _gemini_key.startswith("your_"):
    logger.warning(
        "GEMINI_API_KEY or GOOGLE_API_KEY missing or placeholder; LLM /chat disabled until configured."
    )

app = Flask(__name__)
_cors_origins = [o.strip() for o in CHATBOT_CORS_ORIGINS.split(",") if o.strip()]
CORS(app, origins=_cors_origins or ["http://localhost:3000"])


@app.route("/chat", methods=["POST"])
def chat():
    guard = _require_internal_secret()
    if guard:
        return guard
    claims, err = _verify_chat_jwt()
    if err:
        return err
    assert claims is not None
    uid = claims.get("user_id")
    user_key = (
        f"uid:{int(uid)}"
        if uid is not None
        else f"ip:{request.remote_addr or 'unknown'}"
    )
    if not _llm_budget_allow(user_key):
        return jsonify({"error": "Daily LLM budget exceeded"}), 429
    if not _rate_limit_chat():
        return jsonify({"error": "Too many requests"}), 429

    data = request.json or {}
    user_input = _sanitize_chat_message(str(data.get("message") or ""))
    if not user_input:
        return jsonify({"error": "Empty message"}), 422
    response_payload = _process_chat_message(user_input, user_key)
    return jsonify(response_payload), 200


@app.route("/refresh", methods=["POST"])
def refresh_knowledge():
    """Called by Laravel after admin CRUD operations to force an immediate reload."""
    guard = _require_internal_secret()
    if guard:
        return guard

    global _current_knowledge, _knowledge_fetched_at, _knowledge_from_api, _model, _knowledge_base_chunks
    _current_knowledge, _knowledge_from_api = build_knowledge()
    _knowledge_fetched_at = time.time()
    _knowledge_base_chunks = _build_knowledge_chunks(_current_knowledge)
    _model = None
    logger.info(f"Knowledge force-refreshed via /refresh endpoint (source: {'API' if _knowledge_from_api else 'FALLBACK'})")
    return jsonify({"message": "Knowledge refreshed from database."})


@app.route("/health", methods=["GET"])
def health():
    age = int(time.time() - _knowledge_fetched_at)
    return jsonify({
        "status": "ok",
        "knowledge_age_seconds": age,
        "cache_ttl_seconds": CACHE_TTL_SECONDS,
        "daily_api_limit": DAILY_API_LIMIT,
    })


@app.route("/cache/stats", methods=["GET"])
def cache_stats():
    guard = _require_internal_secret()
    if guard:
        return guard

    _cleanup_api_counters()
    user_key = (request.args.get("user_id") or request.args.get("session_id") or "").strip()
    total_entries = 0
    scoped_entries = None
    try:
        if user_key:
            scoped_entries = sum(1 for _ in _redis_client.scan_iter(match=f"chat:{user_key}:*", count=500))
        total_entries = sum(1 for _ in _redis_client.scan_iter(match="chat:*", count=500))
    except Exception:
        logger.exception("Redis cache stats failed")
        scoped_entries = 0 if user_key else None
        total_entries = 0
    today = _today_key()
    payload = {
        "cache_entries": total_entries,
        "cache_ttl_seconds": CACHE_TTL_SECONDS,
        "daily_api_limit": DAILY_API_LIMIT,
        "daily_api_calls_used": _api_calls_by_day.get(today, 0),
        "per_user_daily_api_limit": PER_USER_DAILY_API_LIMIT,
        "redis_host": REDIS_HOST,
        "redis_port": REDIS_PORT,
        "redis_db": REDIS_DB,
    }
    if user_key:
        payload["user_key"] = user_key
        payload["user_cache_entries"] = scoped_entries
    return jsonify(payload)


@app.route("/internal/test-harness", methods=["POST"])
def internal_test_harness():
    """Tiny internal harness to validate the 6 expected scenarios quickly."""
    if not ENABLE_CHATBOT_TEST_HARNESS:
        return jsonify({"error": "Not found"}), 404

    guard = _require_internal_secret()
    if guard:
        return guard

    data = request.json or {}
    seed_user = str(data.get("user_id") or "harness_user")

    # Scenario 1: Repeated question -> cache hit.
    s1_q = "What is your shipping policy in Morocco?"
    s1_first = _process_chat_message(s1_q, f"{seed_user}_cache_exact")
    s1_second = _process_chat_message(s1_q, f"{seed_user}_cache_exact")

    # Scenario 2: Similar phrasing -> cache hit.
    s2_q1 = "How much is delivery in Morocco?"
    s2_q2 = "what about delivery costs in morocco"
    _process_chat_message(s2_q1, f"{seed_user}_cache_similar")
    s2_second = _process_chat_message(s2_q2, f"{seed_user}_cache_similar")

    # Scenario 3: Known data -> local hit.
    s3_local = _process_chat_message("Do you offer warranty?", f"{seed_user}_local")

    # Scenario 4: Unknown data -> model fallback (local bypass forced for deterministic test).
    s4_model = _process_chat_message(
        "Please recommend a setup for AI video generation under 12000 MAD.",
        f"{seed_user}_model",
        force_no_local=True,
    )

    # Scenario 5: Model failure fallback -> no_data.
    s5_fail = _process_chat_message(
        "Need a very specific unknown product code ZXQ-9872",
        f"{seed_user}_model_fail",
        force_no_local=True,
        force_model_failure=True,
    )

    # Scenario 6: Multilingual behavior.
    s6_ar = _process_chat_message("مرحبا، واش كاين الضمان؟", f"{seed_user}_lang_ar")
    s6_fr = _process_chat_message("Bonjour, avez-vous une garantie ?", f"{seed_user}_lang_fr")
    s6_en = _process_chat_message("Hello, do you have warranty?", f"{seed_user}_lang_en")

    checks = {
        "cache_hit_exact": s1_second.get("source") == "cache",
        "cache_hit_similar": s2_second.get("source") == "cache",
        "local_hit": s3_local.get("source") == "local",
        "model_fallback": s4_model.get("source") in {"model", "no_data"},
        "model_failure_fallback": s5_fail.get("source") == "no_data",
        "multilingual_behavior": (
            s6_ar.get("language") == "ar"
            and s6_fr.get("language") == "fr"
            and s6_en.get("language") == "en"
        ),
    }

    return jsonify(
        {
            "ok": all(checks.values()),
            "checks": checks,
            "results": {
                "scenario_1_cache_exact_first": s1_first,
                "scenario_1_cache_exact_second": s1_second,
                "scenario_2_cache_similar_second": s2_second,
                "scenario_3_local_hit": s3_local,
                "scenario_4_model_fallback": s4_model,
                "scenario_5_model_failure_fallback": s5_fail,
                "scenario_6_lang_ar": s6_ar,
                "scenario_6_lang_fr": s6_fr,
                "scenario_6_lang_en": s6_en,
            },
        }
    )


if __name__ == "__main__":
    # Railway / PaaS: listen on PORT. Local dev: CHATBOT_PORT (default 5000).
    port = int(os.getenv("PORT", os.getenv("CHATBOT_PORT", "5000")))
    logger.info(
        f"Chatbot server starting on http://{CHATBOT_BIND}:{port} (debug={FLASK_DEBUG})"
    )
    app.run(host=CHATBOT_BIND, port=port, debug=FLASK_DEBUG)
