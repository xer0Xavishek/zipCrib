import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getMeApi, loginApi, logoutApi, signupApi } from '../api/auth';

const AuthContext = createContext(null);

/**
 * AuthProvider — hydrates and holds the current user session via /api/auth/me.
 *
 * Why: JWT lives in an httpOnly cookie (invisible to JS), so the client asks
 * the server who is logged in on initial load and exposes `loading` until done.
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
  }, [refreshUser]);

  const login = useCallback(async (credentials) => {
    const res = await loginApi(credentials);
    setUser(res.data?.user || null);
    return res.data?.user;
  }, []);

  const signup = useCallback(async (payload) => {
    const res = await signupApi(payload);
    setUser(res.data?.user || null);
    return res.data?.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await logoutApi();
    } finally {
      setUser(null);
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
