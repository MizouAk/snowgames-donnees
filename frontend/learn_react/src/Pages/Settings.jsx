import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../Composantes/Navbar';
import Footer from '../Composantes/Footer';
import CircularProgress from '@mui/material/CircularProgress';
import { api, fetchAPI } from '../config/api';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import './Settings.css';

function Settings() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, setUser, loading: authLoading } = useAuth();

  // Form states
  const [nameForm, setNameForm]   = useState({ name: '' });
  const [emailForm, setEmailForm] = useState({ email: '' });
  const [pwForm, setPwForm]       = useState({ current_password: '', password: '', password_confirmation: '' });

  // Loading / message states
  const [nameLoading, setNameLoading]   = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [pwLoading, setPwLoading]       = useState(false);

  const [nameMsg, setNameMsg]   = useState(null);
  const [emailMsg, setEmailMsg] = useState(null);
  const [pwMsg, setPwMsg]       = useState(null);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/');
      return;
    }
    setNameForm({ name: user.name });
    setEmailForm({ email: user.email });
  }, [user, authLoading, navigate]);

  const patchSettings = async (payload, setLoading, setMsg) => {
    if (!user) return;
    setLoading(true);
    setMsg(null);
    try {
      const data = await fetchAPI(api.userSettings, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const updated = { ...user, ...data.user };
      setUser(updated);
      setMsg({ type: 'success', text: data.message || 'Updated successfully' });
    } catch (err) {
      setMsg({ type: 'error', text: err.message || 'Update failed' });
    } finally {
      setLoading(false);
    }
  };

  const handleName = (e) => {
    e.preventDefault();
    patchSettings({ name: nameForm.name }, setNameLoading, setNameMsg);
  };

  const handleEmail = (e) => {
    e.preventDefault();
    patchSettings({ email: emailForm.email }, setEmailLoading, setEmailMsg);
  };

  const handlePassword = (e) => {
    e.preventDefault();
    if (pwForm.password !== pwForm.password_confirmation) {
      setPwMsg({ type: 'error', text: t('settings.passwordMismatch') });
      return;
    }
    patchSettings(pwForm, setPwLoading, setPwMsg);
  };

  if (authLoading || !user) return null;

  return (
    <>
      <Navbar />
      <div className="settings-page">
        <div className="settings-container">
          <h1 className="settings-title">{t('settings.title')}</h1>
          <p className="settings-sub">{t('settings.subtitle')}</p>

          {/* ── Update Name ── */}
          <div className="settings-card">
            <h2 className="scard-title">{t('settings.updateName')}</h2>
            <form onSubmit={handleName} className="scard-form">
              <label>{t('auth.name')}</label>
              <input
                type="text"
                value={nameForm.name}
                onChange={(e) => setNameForm({ name: e.target.value })}
                placeholder={t('settings.namePlaceholder')}
                required
                minLength={2}
              />
              {nameMsg && <p className={`scard-msg ${nameMsg.type}`}>{nameMsg.text}</p>}
              <button type="submit" disabled={nameLoading} className="scard-btn">
                {nameLoading ? <CircularProgress size={16} color="inherit" /> : t('settings.save')}
              </button>
            </form>
          </div>

          {/* ── Update Email ── */}
          <div className="settings-card">
            <h2 className="scard-title">{t('settings.updateEmail')}</h2>
            <form onSubmit={handleEmail} className="scard-form">
              <label>{t('auth.email')}</label>
              <input
                type="email"
                value={emailForm.email}
                onChange={(e) => setEmailForm({ email: e.target.value })}
                placeholder={t('settings.emailPlaceholder')}
                required
              />
              {emailMsg && <p className={`scard-msg ${emailMsg.type}`}>{emailMsg.text}</p>}
              <button type="submit" disabled={emailLoading} className="scard-btn">
                {emailLoading ? <CircularProgress size={16} color="inherit" /> : t('settings.save')}
              </button>
            </form>
          </div>

          {/* ── Change Password ── */}
          <div className="settings-card">
            <h2 className="scard-title">{t('settings.changePassword')}</h2>
            <form onSubmit={handlePassword} className="scard-form">
              <label>{t('settings.currentPassword')}</label>
              <input
                type="password"
                value={pwForm.current_password}
                onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
                placeholder={t('settings.currentPassword')}
                required
              />
              <label>{t('settings.newPassword')}</label>
              <input
                type="password"
                value={pwForm.password}
                onChange={(e) => setPwForm({ ...pwForm, password: e.target.value })}
                placeholder={t('settings.newPasswordPlaceholder')}
                required
                minLength={8}
              />
              <label>{t('settings.confirmNewPassword')}</label>
              <input
                type="password"
                value={pwForm.password_confirmation}
                onChange={(e) => setPwForm({ ...pwForm, password_confirmation: e.target.value })}
                placeholder={t('settings.confirmPasswordPlaceholder')}
                required
              />
              {pwMsg && <p className={`scard-msg ${pwMsg.type}`}>{pwMsg.text}</p>}
              <button type="submit" disabled={pwLoading} className="scard-btn">
                {pwLoading ? <CircularProgress size={16} color="inherit" /> : t('settings.updatePassword')}
              </button>
            </form>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

export default Settings;
