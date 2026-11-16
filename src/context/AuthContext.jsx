import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';

/**
 * AUTH STUB – UI only.
 * No real authentication happens here. login() asks the mock api for a demo
 * admin by email and keeps it in sessionStorage so the admin layout "looks"
 * protected. Replace with the real login / token flow when the backend exists
 * (see Admin Login sequence diagram); backend authorization is what actually
 * protects data (NFR-005).
 */
const AuthContext = createContext(null);
const KEY = 'sms_admin_session';

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY));
    } catch {
      return null;
    }
  });

  // Tell the mock api who is acting, so audit log rows show the right admin.
  useEffect(() => {
    api.setCurrentAdmin(admin ? admin.name : 'System');
  }, [admin]);

  const login = useCallback(async (email, password) => {
    const found = await api.login(email, password);
    sessionStorage.setItem(KEY, JSON.stringify(found));
    setAdmin(found);
    return found;
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(KEY);
    setAdmin(null);
  }, []);

  // Module-level permission check used to hide / disable restricted UI.
  const can = useCallback(
    (moduleKey) => {
      if (!admin) return false;
      if (admin.role === 'SUPER_ADMIN') return true;
      return (admin.modules || []).includes(moduleKey);
    },
    [admin]
  );

  const value = useMemo(
    () => ({ admin, isSuperAdmin: admin?.role === 'SUPER_ADMIN', login, logout, can }),
    [admin, login, logout, can]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
