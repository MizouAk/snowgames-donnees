import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import CircularProgress from "@mui/material/CircularProgress";
import { api, fetchAPI } from "../config/api";
import "./ForgotPassword.css";

function ForgotPasswordEmail() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    if (!email.trim()) {
      setError(t("auth.forgot.emailRequired", "Email is required."));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(t("auth.invalidEmail", "Please enter a valid email address"));
      return;
    }

    setLoading(true);
    try {
      const data = await fetchAPI(api.forgotPasswordSendCode, {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), language: i18n.language }),
      });

      setMessage(data.message || t("auth.forgot.sendSuccess", "Reset code sent."));
      navigate("/forgot-password/verify", {
        state: { email: email.trim() },
      });
    } catch (err) {
      const raw = err?.message || "";
      if (raw === "Failed to fetch" || err?.name === "TypeError") {
        setError(
          t(
            "auth.networkOrCors",
            "Could not reach the server. If you are on another address (e.g. another port), add it to Laravel config/cors.php allowed_origins."
          )
        );
      } else {
        setError(raw || t("auth.error", "An error occurred."));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forgot-password-page">
      <div className="forgot-password-card">
        <h1>Forgot Password</h1>
        <p>{t("auth.forgot.emailStepDescription", "Enter your email and we will send a 6-digit reset code.")}</p>

        {error ? <div className="forgot-error">{error}</div> : null}
        {message ? <div className="forgot-success">{message}</div> : null}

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

          <button type="submit" disabled={loading}>
            {loading ? <CircularProgress size={18} /> : t("auth.forgot.sendCodeBtn", "Send Reset Code")}
          </button>
        </form>

        <div className="forgot-links">
          <Link to="/login">{t("auth.forgot.backToLogin", "Back to login")}</Link>
        </div>
      </div>
    </div>
  );
}

export default ForgotPasswordEmail;
