import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { api, fetchAPI } from '../config/api';
import { useAuth } from '../context/AuthContext';
import './Login.css';

/**
 * Laravel redirects here with ?exchange= after Google OAuth.
 * Exchanges one-time code for a server session (httpOnly cookie).
 */
function GoogleAuthCallback() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const message = t('auth.googleFinishing', 'Signing you in…');

  useEffect(() => {
    const exchange = searchParams.get('exchange');
    if (!exchange) {
      navigate('/login?error=google_missing_exchange', { replace: true });
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const data = await fetchAPI(api.googleOAuthExchange, {
          method: 'POST',
          body: JSON.stringify({ exchange }),
        });
        if (cancelled) return;
        if (data?.user) {
          setUser(data.user);
          try {
            window.dispatchEvent(new Event('promoCartUpdated'));
          } catch {
            /* ignore */
          }
          window.location.assign('/');
          return;
        }
        throw new Error(t('auth.googleProfileFailed', 'Could not load profile'));
      } catch {
        if (!cancelled) {
          navigate('/login?error=google_callback', { replace: true });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [navigate, searchParams, setUser, t]);

  return (
    <div className="login-layout">
      <main className="login-page">
        <div className="login-page-inner">
          <Box className="login-card" sx={{ textAlign: 'center' }}>
            <CircularProgress size={36} sx={{ color: '#0ea5e9' }} />
            <Box component="p" sx={{ marginTop: 2, color: '#64748b' }}>
              {message}
            </Box>
          </Box>
        </div>
      </main>
    </div>
  );
}

export default GoogleAuthCallback;
