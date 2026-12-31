import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import CircularProgress from "@mui/material/CircularProgress";
import { api, fetchAPI } from "../config/api";
import { useAuth } from "../context/AuthContext";
import "./ForgotPassword.css";

function ForgotPasswordReset() {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { setUser } = useAuth();
  const [email, setEmail] = useState(location.state?.email || "");
  const [code, setCode] = useState(location.state?.code || "");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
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
    if (!/^\d{6}$/.test(code)) {
      setError(t("auth.forgot.codeInvalidFormat", "Code must be exactly 6 digits."));
      return;
    }
    if (password.length < 8) {
      setError(t("auth.forgot.passwordTooShort8", "Password must be at least 8 characters."));
      return;
    }
    if (password !== passwordConfirmation) {
      setError(t("auth.passwordMismatch", "Passwords do not match"));
      return;
    }

    setLoading(true);
    try {
      const data = await fetchAPI(api.forgotPasswordReset, {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          code,
          password,
          password_confirmation: passwordConfirmation,
          language: i18n.language,
        }),
      });

      if (data?.user) {
        setUser(data.user);
        try {
          window.dispatchEvent(new Event("promoCartUpdated"));
        } catch {
          /* ignore */
        }
        navigate("/", { replace: true });
        return;
      }

      setMessage(data?.message || t("auth.forgot.resetSuccess", "Password reset successfully."));
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.message || "An error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forgot-password-page">
      <div className="forgot-password-card">
        <h1>{t("auth.forgot.resetTitle", "Reset Password")}</h1>
        <p>{t("auth.forgot.resetDescription", "Set a new secure password for your account.")}</p>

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

          <label htmlFor="password">{t("auth.forgot.newPassword", "New Password")}</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t("auth.forgot.newPasswordPlaceholder", "At least 8 characters")}
            disabled={loading}
          />

          <label htmlFor="passwordConfirmation">{t("auth.confirmPassword", "Confirm Password")}</label>
          <input
            id="passwordConfirmation"
            type="password"
            value={passwordConfirmation}
            onChange={(e) => setPasswordConfirmation(e.target.value)}
            placeholder={t("auth.forgot.confirmNewPasswordPlaceholder", "Repeat your new password")}
            disabled={loading}
          />

          <button type="submit" disabled={loading}>
            {loading ? <CircularProgress size={18} /> : t("auth.forgot.resetBtn", "Reset Password")}
          </button>
        </form>

        <div className="forgot-links">
          <Link to="/login">{t("auth.forgot.backToLogin", "Back to login")}</Link>
        </div>
      </div>
    </div>
  );
}

export default ForgotPasswordReset;
