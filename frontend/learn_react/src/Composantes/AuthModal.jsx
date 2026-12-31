import { useState } from "react";
import CircularProgress from '@mui/material/CircularProgress';
import "./AuthModal.css";
import { api, fetchAPI } from "../config/api";
import { useTranslation } from 'react-i18next';
import { useAuth } from "../context/AuthContext";

function AuthModal({ close }) {
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const { t, i18n } = useTranslation();
  const { setUser } = useAuth();

  const resolveLanguage = () => {
    const raw = String(i18n.language || "en").toLowerCase();
    if (raw.startsWith("ar")) return "ar";
    if (raw.startsWith("fr")) return "fr";
    return "en";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const url = isLogin ? api.login : api.register;
      const body = isLogin
        ? { email, password }
        : { name, email, password, password_confirmation: passwordConfirm, language: resolveLanguage() };

      const data = await fetchAPI(url, {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (data?.user) {
        setUser(data.user);
        close();
        window.location.reload();
      } else {
        throw new Error("Authentication failed");
      }
    } catch (err) {
      const ve = err.payload?.errors;
      setError(ve ? Object.values(ve).flat().join(", ") : err.message || "An error occurred");
      console.error("Auth error:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-overlay">
      <div className="auth-box">
        <button className="close-btn" onClick={close}>✖</button>

        <h2>{isLogin ? t('auth.login') : t('auth.register')}</h2>

        {error && <div className="error-message">{error}</div>}

        <form onSubmit={handleSubmit}>
          {!isLogin && (
            <input
              type="text"
              placeholder={t('auth.name')}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required={!isLogin}
            />
          )}

          <input
            type="email"
            placeholder={t('auth.email')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <input
            type="password"
            placeholder={t('auth.password')}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          {!isLogin && (
            <input
              type="password"
              placeholder={t('auth.confirmPassword')}
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              required={!isLogin}
            />
          )}

          <button type="submit" className="auth-btn" disabled={loading}>
            {loading
              ? <CircularProgress size={18} color="inherit" />
              : isLogin
              ? t('auth.signIn')
              : t('auth.signUp')}
          </button>
        </form>

        <p className="switch-text">
          {isLogin ? t('auth.noAccount') : t('auth.haveAccount')}
          <span onClick={() => setIsLogin(!isLogin)}>
            {isLogin ? ' ' + t('auth.signUp') : ' ' + t('auth.signIn')}
          </span>
        </p>
      </div>
    </div>
  );
}

export default AuthModal;
