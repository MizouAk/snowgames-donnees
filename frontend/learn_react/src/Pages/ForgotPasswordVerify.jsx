import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import CircularProgress from "@mui/material/CircularProgress";
import { api, fetchAPI } from "../config/api";
import "./ForgotPassword.css";

function ForgotPasswordVerify() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState(location.state?.email || "");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!email.trim()) {
      setError(t("auth.forgot.emailRequired", "Email is required."));
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setError(t("auth.forgot.codeInvalidFormat", "Code must be exactly 6 digits."));
      return;
    }

    setLoading(true);
    try {
      await fetchAPI(api.forgotPasswordVerifyCode, {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), code, language: i18n.language }),
      });

      navigate("/forgot-password/reset", {
        state: { email: email.trim(), code },
      });
    } catch (err) {
      setError(err.message || "An error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forgot-password-page">
      <div className="forgot-password-card">
        <h1>{t("auth.forgot.verifyTitle", "Verify Code")}</h1>
        <p>{t("auth.forgot.verifyDescription", "Enter your email and the 6-digit code you received.")}</p>

        {error ? <div className="forgot-error">{error}</div> : null}

        <form onSubmit={handleSubmit}>
          <label htmlFor="email">{t("auth.email", "Email")}</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t("auth.emailPlaceholder", "you@example.com")}
            disabled={loading}
          />

          <label htmlFor="code">{t("auth.forgot.codeLabel", "Reset Code")}</label>
          <input
            id="code"
            type="text"
            inputMode="numeric"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder={t("auth.forgot.codePlaceholder", "123456")}
            disabled={loading}
          />

          <button type="submit" disabled={loading}>
            {loading ? <CircularProgress size={18} /> : t("auth.forgot.verifyBtn", "Verify Code")}
          </button>
        </form>

        <div className="forgot-links">
          <Link to="/forgot-password">{t("auth.forgot.resendCode", "Resend code")}</Link>
        </div>
      </div>
    </div>
  );
}

export default ForgotPasswordVerify;
