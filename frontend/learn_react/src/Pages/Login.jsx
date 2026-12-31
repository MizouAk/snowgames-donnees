import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import CircularProgress from '@mui/material/CircularProgress';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import Navbar from '../Composantes/Navbar';
import { api, fetchAPI } from '../config/api';
import { useAuth } from '../context/AuthContext';
import './Login.css';

function Login() {
  const [searchParams] = useSearchParams();
  const { t, i18n } = useTranslation();
  const { setUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const code = searchParams.get('error');
    if (!code || !code.startsWith('google')) return;
    const map = {
      google_auth_failed: t('auth.googleErrorAuth', 'Google sign-in was cancelled or failed.'),
      google_denied: t('auth.googleErrorDenied', 'You did not allow access with your Google account.'),
      google_state: t('auth.googleErrorState', 'Session expired. Close other tabs and try Google sign-in again.'),
      google_invalid_grant: t('auth.googleErrorGrant', 'The Google login link expired. Try "Continue with Google" again.'),
      google_no_email: t('auth.googleErrorEmail', 'Google did not return an email for this account.'),
      google_missing_token: t('auth.googleErrorToken', 'Missing token. Please try again.'),
      google_missing_exchange: t('auth.googleErrorToken', 'Missing sign-in code. Please try again.'),
      google_callback: t('auth.googleErrorCallback', 'Could not finish Google sign-in.'),
    };
    setError(map[code] || t('auth.googleErrorGeneric', 'Google sign-in failed.'));
  }, [searchParams, t]);

  const validateForm = () => {
    if (!email || !password) {
      setError(t('auth.fillAllFields', 'Please fill in all fields'));
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(t('auth.invalidEmail', 'Please enter a valid email address'));
      return false;
    }
    if (password.length < 6) {
      setError(t('auth.passwordTooShort', 'Password must be at least 6 characters'));
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!validateForm()) return;

    setLoading(true);

    try {
      const data = await fetchAPI(api.login, {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      if (data?.user) {
        setUser(data.user);
        const next = searchParams.get('next');
        const safe =
          next && next.startsWith('/') && !next.startsWith('//') ? next : null;
        if (safe) {
          try {
            sessionStorage.setItem('postLoginRedirect', safe);
          } catch {
            /* ignore */
          }
        }
        try {
          window.dispatchEvent(new Event('promoCartUpdated'));
        } catch {
          /* ignore */
        }
        window.location.assign('/');
      } else {
        throw new Error(t('auth.loginFailed', 'Login failed'));
      }
    } catch (err) {
      const ve = err.payload?.errors;
      setError(
        ve ? Object.values(ve).flat().join(', ') : err.message || t('auth.error', 'An error occurred')
      );
      console.error('Login error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-layout" key={i18n.language}>
      <Navbar />
      <main className="login-page">
        <div className="login-page-inner">
          <div className="login-card">
          <h1 className="login-form-title">{t('nav.login', 'Login')}</h1>
          {error ? <div className="login-alert" role="alert">{error}</div> : null}

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <div className="login-field">
              <label htmlFor="login-email">{t('auth.email', 'Email')}</label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder={t('auth.emailPlaceholder', 'your@email.com')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                className="login-input"
              />
            </div>

            <div className="login-field">
              <label htmlFor="login-password">{t('auth.password', 'Password')}</label>
              <div className="login-input-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder={t('auth.passwordPlaceholder', 'Enter your password')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  className="login-input login-input--with-toggle"
                />
                <button
                  type="button"
                  className="login-toggle-password"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword
                      ? t('auth.hidePassword', 'Hide password')
                      : t('auth.showPassword', 'Show password')
                  }
                  disabled={loading}
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <VisibilityOff sx={{ fontSize: 20 }} />
                  ) : (
                    <Visibility sx={{ fontSize: 20 }} />
                  )}
                </button>
              </div>
            </div>

            <button type="submit" className="login-submit" disabled={loading}>
              {loading ? (
                <>
                  <CircularProgress size={20} sx={{ color: '#fff' }} />
                  <span>{t('auth.loggingIn', 'Logging in...')}</span>
                </>
              ) : (
                t('auth.signIn', 'Sign In')
              )}
            </button>
          </form>

          <div className="login-google-wrap">
            <Link to="/auth/google" className="login-google-btn" tabIndex={loading ? -1 : 0}>
              <span className="login-google-icon" aria-hidden>
                <svg viewBox="0 0 24 24" focusable="false">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-.9 2.2-1.9 2.9v2.4h3.1c1.8-1.7 2.8-4.1 2.8-7.1 0-.7-.1-1.4-.2-2H12z" />
                  <path fill="#34A853" d="M12 22c2.6 0 4.8-.9 6.4-2.4l-3.1-2.4c-.9.6-2 .9-3.3.9-2.5 0-4.6-1.7-5.3-4H3.5v2.5C5.1 19.8 8.3 22 12 22z" />
                  <path fill="#4A90E2" d="M6.7 14.1c-.2-.6-.3-1.3-.3-2.1s.1-1.4.3-2.1V7.4H3.5A10 10 0 0 0 2.4 12c0 1.7.4 3.3 1.1 4.6l3.2-2.5z" />
                  <path fill="#FBBC05" d="M12 5.9c1.4 0 2.7.5 3.7 1.4l2.8-2.8C16.8 2.9 14.6 2 12 2 8.3 2 5.1 4.2 3.5 7.4l3.2 2.5c.7-2.3 2.8-4 5.3-4z" />
                </svg>
              </span>
              {t('auth.loginWithGoogle', 'Continue with Google')}
            </Link>
          </div>

          <div className="login-meta">
            <Link to="/forgot-password" className="login-meta-link">
              {t('auth.forgotPassword', 'Forgot password?')}
            </Link>
          </div>

          <p className="login-register">
            {t('auth.noAccount', "Don't have an account?")}{' '}
            <Link to="/register" className="login-meta-link login-meta-link--strong">
              {t('auth.registerHere', 'Register here')}
            </Link>
          </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Login;
