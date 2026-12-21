import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getMeApi, loginApi, logoutApi, signupApi } from '../api/auth';

const AuthContext = createContext(null);
const AUTH_SYNC_KEY = 'zipcrib_auth_sync';

function broadcastAuthChange() {
  try {
    localStorage.setItem(AUTH_SYNC_KEY, String(Date.now()));
  } catch {
    // ignore storage errors in restricted contexts
  }
}

/**
 * AuthProvider — hydrates and holds the current user session via /api/auth/me.
 *
 * Syncs active cookie identity across browser tabs (on focus, visibility change,
 * and localStorage broadcast) so switching between Brand/Owner tabs never submits
 * requests with a stale React user state after another tab logs in.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await getMeApi();
      setUser(res.data?.user || null);
      return res.data?.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();

    const onFocus = () => refreshUser();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshUser();
    };
    const onStorage = (e) => {
      if (e.key === AUTH_SYNC_KEY) refreshUser();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const res = await loginApi(credentials);
    setUser(res.data?.user || null);
    broadcastAuthChange();
    return res.data?.user;
  }, []);

  const signup = useCallback(async (payload) => {
    const res = await signupApi(payload);
    setUser(res.data?.user || null);
    broadcastAuthChange();
    return res.data?.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } finally {
      setUser(null);
      broadcastAuthChange();
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      setUser,
      refreshUser,
      login,
      signup,
      logout,
    }),
    [user, loading, refreshUser, login, signup, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

/**
 * Safe version for shared layout chrome that may also be previewed standalone.
 */
export function useAuthOptional() {
  return useContext(AuthContext);
}
