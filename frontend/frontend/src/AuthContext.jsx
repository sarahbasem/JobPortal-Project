import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getToken, setToken } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken()); // only wait if there is a token to check

  const loadMe = useCallback(async () => {
    try {
      const me = await api('/auth/me');
      setUser(me);
      return me;
    } catch {
      setToken(null); // expired or invalid session
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (getToken()) loadMe(); }, [loadMe]);

  // api.js fires this when the server rejects our token: show the logged-out state straight away.
  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('auth-expired', onExpired);
    return () => window.removeEventListener('auth-expired', onExpired);
  }, []);

  async function login(email, password) {
    const { token } = await api('/auth/login', { method: 'POST', body: { email, password } });
    setToken(token);
    return loadMe(); // the signed-in user, so the caller can decide where to go
  }

  async function register(form) {
    const { token } = await api('/auth/register', { method: 'POST', body: form });
    setToken(token);
    await loadMe();
  }

  async function logout() {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    setToken(null);
    setUser(null);
  }

  const value = {
    user,
    loading,
    isSeeker: !!user?.seekerId,
    isEmployer: !!user?.companyIds?.length,
    isAgent: !!user?.roles?.includes('Support Agent'),
    isAdmin: !!user?.roles?.includes('Admin'),
    isRecruiter: !!user?.roles?.includes('Recruiter'),
    login,
    register,
    logout,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
