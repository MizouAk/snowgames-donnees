import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import CircularProgress from '@mui/material/CircularProgress';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import Navbar from '../Composantes/Navbar';
import { api, fetchAPI } from '../config/api';
import { useAuth } from '../context/AuthContext';
import './Login.css';

function Register() {
  const { t, i18n } = useTranslation();
  const { setUser } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);

  const resolveLanguage = () => {
    const raw = String(i18n.language || 'en').toLowerCase();
    if (raw.startsWith('ar')) return 'ar';
    if (raw.startsWith('fr')) return 'fr';
    return 'en';
  };

  const validateForm = () => {
    if (!name || !email || !password || !passwordConfirm) {
      setError(t('auth.fillAllFields', 'Please fill in all fields'));
      return false;
    }

    if (name.trim().length < 2) {
      setError(t('auth.nameTooShort', 'Name must be at least 2 characters'));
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

    if (password !== passwordConfirm) {
      setError(t('auth.passwordMismatch', 'Passwords do not match'));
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
      const data = await fetchAPI(api.register, {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          password_confirmation: passwordConfirm,
          language: resolveLanguage(),
        }),
      });

      if (data?.user) {
        setUser(data.user);
        try {
          window.dispatchEvent(new Event('promoCartUpdated'));
        } catch {
          /* ignore */
        }
        window.location.assign('/');
      } else {
        throw new Error(t('auth.registrationFailed', 'Registration failed'));
      }
    } catch (err) {
      const ve = err.payload?.errors;
      setError(
        ve ? Object.values(ve).flat().join(', ') : err.message || t('auth.error', 'An error occurred')
      );
      console.error('Register error:', err);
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
            <h1 className="login-form-title">{t('nav.register', 'Register')}</h1>
            {error ? <div className="login-alert" role="alert">{error}</div> : null}

            <form onSubmit={handleSubmit} className="login-form" noValidate>
              <div className="login-field">
                <label htmlFor="register-name">{t('auth.name', 'Full Name')}</label>
                <input
                  id="register-name"
                  type="text"
                  autoComplete="name"
                  placeholder={t('auth.namePlaceholder', 'John Doe')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={loading}
                  className="login-input"
                />
              </div>

              <div className="login-field">
                <label htmlFor="register-email">{t('auth.email', 'Email')}</label>
                <input
                  id="register-email"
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
                <label htmlFor="register-password">{t('auth.password', 'Password')}</label>
                <div className="login-input-wrap">
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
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

              <div className="login-field">
                <label htmlFor="register-password-confirm">{t('auth.confirmPassword', 'Confirm Password')}</label>
                <div className="login-input-wrap">
                  <input
                    id="register-password-confirm"
                    type={showPasswordConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder={t('auth.confirmPasswordPlaceholder', 'Confirm your password')}
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                    disabled={loading}
                    className="login-input login-input--with-toggle"
                  />
                  <button
                    type="button"
                    className="login-toggle-password"
                    onClick={() => setShowPasswordConfirm(!showPasswordConfirm)}
                    aria-label={
                      showPasswordConfirm
                        ? t('auth.hidePassword', 'Hide password')
                        : t('auth.showPassword', 'Show password')
                    }
                    disabled={loading}
                    tabIndex={-1}
                  >
                    {showPasswordConfirm ? (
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
                    <span>{t('auth.creating', 'Creating account...')}</span>
                  </>
                ) : (
                  t('auth.signUp', 'Create Account')
                )}
              </button>
            </form>

            <p className="login-register">
              {t('auth.haveAccount', 'Already have an account?')}{' '}
              <Link to="/login" className="login-meta-link login-meta-link--strong">
                {t('auth.loginHere', 'Sign in here')}
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Register;
