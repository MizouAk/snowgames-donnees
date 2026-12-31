import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { api, fetchAPI } from '../config/api';
import { setPromoCartAuthUser } from '../utils/promoCart';

const AuthContext = createContext({
  user: null,
  loading: true,
  setUser: () => {},
  refreshUser: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const hasAuthHint =
        typeof document !== 'undefined' &&
        /(?:^|;\s*)(XSRF-TOKEN|laravel_session)=/.test(document.cookie || '');

      // Avoid noisy guest 401 calls on first page load when no auth cookies are present.
      if (!hasAuthHint) {
        setUser(null);
        return;
      }

      const response = await fetch(api.user, {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (response.status === 401) {
        setUser(null);
        return;
      }

      if (!response.ok) {
        throw new Error(`Failed to refresh user: ${response.status}`);
      }

      const data = await response.json();
      setUser(data?.user ?? null);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refreshUser();
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    const onExpired = () => setUser(null);
    window.addEventListener('auth:session-expired', onExpired);
    return () => {
      cancelled = true;
      window.removeEventListener('auth:session-expired', onExpired);
    };
  }, [refreshUser]);

  useEffect(() => {
    setPromoCartAuthUser(user);
  }, [user]);

  const logout = useCallback(async () => {
    try {
      await fetchAPI(api.logout, { method: 'POST', body: JSON.stringify({}) });
    } catch {
      /* session may already be invalid */
    }
    setUser(null);
    setPromoCartAuthUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      setUser,
      refreshUser,
      logout,
    }),
    [user, loading, refreshUser, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
