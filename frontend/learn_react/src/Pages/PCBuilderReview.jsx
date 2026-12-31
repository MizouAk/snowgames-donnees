import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useSpring } from "framer-motion";
import Navbar from "../Composantes/Navbar";
import Footer from "../Composantes/Footer";
import { api, fetchAPI, resolveProductImage } from "../config/api";
import { PLACEHOLDER_IMG } from "../utils/placeholder";
import { useAuth } from "../context/AuthContext";
import "./PCBuilderReview.css";

import PcReview3DPreview from "../Composantes/PcReview3DPreview";

const REQUIRED_BUILD_KEYS = ["cpu", "gpu", "ram", "storage", "motherboard", "psu", "case"];

const PC_TYPES_BLOCKLIST = ["cpu", "gpu", "ram", "storage", "motherboard", "psu", "case", "cooling"];

const EXCLUDED_CATEGORY_SUBSTRINGS = [
  "pc gamer",
  "offers",
  "offres",
  "laptops",
  "laptop gaming",
  "ssd",
  "hdd",
  "motherboard",
  "mainboard",
  "cpu",
  "processeur",
  "carte graphique",
  "refroidissement",
  "psu",
  "alimentation",
  "casier",
  "boitier",
  "boîtier",
  "carte mere",
  "carte mère",
  "gpu",
  "ram",
  "mémoire",
  "memoire",
  "stockage",
  "nvme",
];

const ACCESSORY_HINTS = {
  mouse: ["mouse", "souris"],
  keyboard: ["keyboard", "clavier"],
  headset: ["headset", "casque", "headphone"],
  monitor: ["monitor", "écran", "ecran", "display"],
};

const BUILD_ROW_IDS = [
  { id: "cpu", icon: "🧠" },
  { id: "gpu", icon: "🎮" },
  { id: "ram", icon: "⚡" },
  { id: "storage", icon: "💾" },
  { id: "motherboard", icon: "🧩" },
  { id: "psu", icon: "🔌" },
  { id: "case", icon: "🗄️" },
  { id: "cooling", icon: "❄️" },
];

const TAB_ORDER = ["all", "mouse", "keyboard", "headset", "monitor", "other"];

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function guessAccessoryCategory(name = "", categoryName = "") {
  const text = `${name} ${categoryName}`.toLowerCase();
  for (const [key, words] of Object.entries(ACCESSORY_HINTS)) {
    if (words.some((w) => text.includes(w))) return key;
  }
  return "other";
}

function isValidAccessoryProduct(product) {
  if (product.is_pc_component === true || product.is_pc_component === 1) return false;
  const pType = product.type ? String(product.type).toLowerCase() : null;
  if (pType && PC_TYPES_BLOCKLIST.includes(pType)) return false;

  const catNorm = normalizeText(product.category?.name || "");
  for (const ex of EXCLUDED_CATEGORY_SUBSTRINGS) {
    if (catNorm.includes(normalizeText(ex))) return false;
  }
  return true;
}

function StickyTotal({ value, currency }) {
  const spring = useSpring(value, { stiffness: 120, damping: 22, mass: 0.5 });
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    spring.set(value);
  }, [spring, value]);

  useEffect(() => {
    return spring.on("change", (latest) => setDisplay(latest));
  }, [spring]);

  return (
    <span className="pc-review-total-amount">
      {display.toFixed(2)} {currency}
    </span>
  );
}

const listVariants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.05, delayChildren: 0.06 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.28 } },
};

function PCBuilderReview() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const currency = t("common.currency");

  const buildRowMeta = useMemo(
    () =>
      BUILD_ROW_IDS.map((row) => ({
        ...row,
        label: t(`pcBuilder.categories.${row.id}`),
      })),
    [t]
  );

  const tabLabels = useMemo(
    () => ({
      all: t("pcBuilderReview.tabs.all"),
      mouse: t("pcBuilderReview.tabs.mouse"),
      keyboard: t("pcBuilderReview.tabs.keyboard"),
      headset: t("pcBuilderReview.tabs.headset"),
      monitor: t("pcBuilderReview.tabs.monitor"),
      other: t("pcBuilderReview.tabs.other"),
    }),
    [t]
  );

  const [build] = useState(() => {
    try {
      const raw = localStorage.getItem("pcBuilderBuild");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [accessories, setAccessories] = useState([]);
  const [selectedAccessories, setSelectedAccessories] = useState([]);
  const [loadingAccessories, setLoadingAccessories] = useState(false);
  const [adding, setAdding] = useState(false);
  const [activeTab, setActiveTab] = useState("all");

  useEffect(() => {
    const ok = REQUIRED_BUILD_KEYS.every((k) => build[k]);
    if (!ok) {
      navigate("/pc-builder", { replace: true });
    }
  }, [build, navigate]);

  useEffect(() => {
    const loadAccessories = async () => {
      setLoadingAccessories(true);
      try {
        const res = await fetchAPI(api.productsAccessories);
        const page = res?.data;
        const list = Array.isArray(page?.data) ? page.data : [];
        const mapped = list
          .filter(isValidAccessoryProduct)
          .map((p) => ({
            ...p,
            accessoryCategory: guessAccessoryCategory(p.name, p.category?.name || ""),
          }));
        setAccessories(mapped);
      } catch (e) {
        setAccessories([]);
      } finally {
        setLoadingAccessories(false);
      }
    };
    loadAccessories();
  }, []);

  const filteredByTab = useMemo(() => {
    if (activeTab === "all") return accessories;
    return accessories.filter((a) => a.accessoryCategory === activeTab);
  }, [accessories, activeTab]);

  const buildRows = useMemo(
    () =>
      buildRowMeta
        .map((row) => {
          if (row.id === "storage") {
            const parts = [build.storage?.ssd, build.storage?.hdd].filter(Boolean);
            return parts.length ? { ...row, products: parts } : null;
          }
          if (row.id === "cooling") {
            const parts = Array.isArray(build.cooling) ? build.cooling.filter(Boolean) : [];
            return parts.length ? { ...row, products: parts } : null;
          }
          return build[row.id] ? { ...row, products: [build[row.id]] } : null;
        })
        .filter(Boolean),
    [buildRowMeta, build]
  );

  const buildTotal = useMemo(
    () =>
      buildRows.reduce(
        (sum, row) => sum + row.products.reduce((sub, p) => sub + Number(p?.price || 0), 0),
        0
      ),
    [buildRows]
  );

  const accessoriesTotal = useMemo(
    () => selectedAccessories.reduce((sum, i) => sum + Number(i?.price || 0), 0),
    [selectedAccessories]
  );

  const total = buildTotal + accessoriesTotal;
  const coreCount = REQUIRED_BUILD_KEYS.filter((k) => build[k]).length;

  const toggleAccessory = (product) => {
    setSelectedAccessories((prev) => {
      const exists = prev.some((i) => i.id === product.id);
      return exists ? prev.filter((i) => i.id !== product.id) : [...prev, product];
    });
  };

  const handleAddAllToCart = async () => {
    if (!user) {
      navigate("/login?next=" + encodeURIComponent("/pc-builder/review"), { replace: true });
      return;
    }

    const components = Object.fromEntries(
      Object.entries(build).map(([type, product]) => [type, product?.id]).filter(([, id]) => !!id)
    );
    const accessoriesPayload = selectedAccessories.map((a) => a.id);

    setAdding(true);
    try {
      await fetchAPI(api.addBuildToCart, {
        method: "POST",
        body: JSON.stringify({
          components,
          accessories: accessoriesPayload,
        }),
      });
      window.dispatchEvent(new Event("cartUpdated"));
      navigate("/cart");
    } catch (error) {
      if (error?.status === 401) {
        navigate("/login?next=" + encodeURIComponent("/pc-builder/review"), { replace: true });
        return;
      }
      console.error("Failed to add build to cart:", error);
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <Navbar />
      <motion.div
        className="pc-review-page"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35 }}
      >
        <header className="pc-review-header">
          <h1>{t("pcBuilderReview.title")}</h1>
          <p>{t("pcBuilderReview.subtitle")}</p>
        </header>

        <div className="pc-review-layout">
          <motion.section
            className="pc-review-left"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
          >
            <div className="pc-review-section-head">
              <h2>{t("pcBuilderReview.accessories")}</h2>
              <p className="pc-review-muted">{t("pcBuilderReview.accessoriesHint")}</p>
            </div>

            <div className="pc-review-tabs" role="tablist" aria-label={t("pcBuilderReview.tabsAria")}>
              {TAB_ORDER.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab}
                  className={`pc-review-tab ${activeTab === tab ? "active" : ""}`}
                  onClick={() => setActiveTab(tab)}
                >
                  {tabLabels[tab]}
                </button>
              ))}
            </div>

            {loadingAccessories && (
              <div className="pc-review-loading">{t("pcBuilderReview.loadingAccessories")}</div>
            )}

            {!loadingAccessories && filteredByTab.length === 0 && (
              <p className="pc-review-empty">{t("pcBuilderReview.emptyFilter")}</p>
            )}

            <motion.div
              className="pc-accessory-grid"
              key={activeTab}
              variants={listVariants}
              initial="hidden"
              animate="show"
            >
              {filteredByTab.map((item) => {
                const selected = selectedAccessories.some((s) => s.id === item.id);
                return (
                  <motion.article
                    key={item.id}
                    className={`pc-accessory-card ${selected ? "selected" : ""}`}
                    variants={cardVariants}
                    whileHover={{ y: -4, scale: 1.02, boxShadow: "0 16px 32px rgba(15, 23, 42, 0.12)" }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="pc-accessory-img-wrap">
                      <img src={resolveProductImage(item) || PLACEHOLDER_IMG} alt={item.name} loading="lazy" />
                    </div>
                    <h3 className="pc-accessory-title">{item.name}</h3>
                    <p className="pc-accessory-price">
                      {Number(item.price).toFixed(2)} {currency}
                    </p>
                    <motion.button
                      type="button"
                      className={`pc-accessory-add ${selected ? "is-added" : ""}`}
                      onClick={() => toggleAccessory(item)}
                      whileTap={{ scale: 0.96 }}
                    >
                      {selected ? t("pcBuilderReview.remove") : t("pcBuilderReview.add")}
                    </motion.button>
                  </motion.article>
                );
              })}
            </motion.div>
          </motion.section>

          <motion.aside
            className="pc-review-right"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
          >
            <div className="pc-review-sticky-column">
              <PcReview3DPreview
                build={build}
                title={t("pcBuilderReview.preview3dTitle")}
                hint={t("pcBuilderReview.preview3dHint")}
              />
              <div className="pc-review-sticky-inner">
              <div className="pc-review-section-head">
                <h2>{t("pcBuilderReview.yourBuild")}</h2>
                <p className="pc-review-muted">
                  {t("pcBuilderReview.coreSummary", {
                    coreCount,
                    coreTotal: REQUIRED_BUILD_KEYS.length,
                    itemCount: buildRows.length,
                  })}
                </p>
              </div>

              <ul className="pc-review-build-list">
                <AnimatePresence initial={false}>
                  {buildRows.map((row) => {
                    return (
                      <motion.li
                        key={row.id}
                        layout
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="pc-review-build-row"
                      >
                        <span className="pc-review-build-icon" aria-hidden="true">
                          {row.icon}
                        </span>
                        <div className="pc-review-build-text">
                          <span className="pc-review-build-label">{row.label}</span>
                          <span className="pc-review-build-name">
                            {row.products.map((p) => p?.name).join(" + ")}
                          </span>
                        </div>
                        <span className="pc-review-build-price">
                          {row.products
                            .reduce((sum, p) => sum + Number(p?.price || 0), 0)
                            .toFixed(2)}{" "}
                          {currency}
                        </span>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>

              <div className="pc-review-build-total">
                <span>{t("pcBuilderReview.buildSubtotal")}</span>
                <strong>
                  {buildTotal.toFixed(2)} {currency}
                </strong>
              </div>
              <div className="pc-review-checkout-inline">
                <div className="pc-review-checkout-inline-info">
                  <span className="pc-review-checkout-inline-label">{t("pcBuilderReview.grandTotalLabel")}</span>
                  <StickyTotal value={total} currency={currency} />
                </div>
                <motion.button
                  type="button"
                  className="pc-review-checkout-btn"
                  onClick={handleAddAllToCart}
                  disabled={adding || !buildRows.length}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  {adding ? t("pcBuilderReview.adding") : t("pcBuilderReview.addAllToCart")}
                </motion.button>
              </div>
            </div>
            </div>
          </motion.aside>
        </div>
      </motion.div>
      <Footer />
    </>
  );
}

export default PCBuilderReview;
