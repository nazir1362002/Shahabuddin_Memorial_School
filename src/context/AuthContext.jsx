import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { setSessionHandlers, tokenStore } from '../api/http.js';

/**
 * Real admin session (Phase 7).
 *
 * - login() calls the API. The access token (30 min) is kept in sessionStorage by the api client;
 *   the refresh token is an httpOnly cookie managed by the server, so no script can read it.
 * - The admin profile is also kept in sessionStorage so a page reload does not log you out. On
 *   start it is checked against the server (api.me); an expired token is refreshed silently.
 * - When the session cannot be renewed (cookie expired, signed out elsewhere, account disabled)
 *   the admin is cleared and the admin layout sends the person back to the sign-in screen.
 * - admin.mustChangePassword is true after a Super Admin set a temporary password: the layout then
 *   shows the "Change password" screen before anything else.
 * - Hiding menu items with can() is only presentation. The server enforces every permission (NFR-005).
 */
const AuthContext = createContext(null);
const KEY = 'sms_admin_session';

const readStored = () => {
  try {
    const admin = JSON.parse(sessionStorage.getItem(KEY));
    return admin && tokenStore.get() ? admin : null;
  } catch {
    return null;
  }
};
const writeStored = (admin) => {
  try {
    if (admin) sessionStorage.setItem(KEY, JSON.stringify(admin));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
};

export function AuthProvider({ children }) {
  const [admin, setAdminState] = useState(readStored);

  const setAdmin = useCallback((next) => {
    writeStored(next);
    setAdminState(next);
  }, []);

  // The api client tells us when a silent refresh happened (modules may have changed) or when the
  // session is over.
  useEffect(() => {
    setSessionHandlers({
      onRefreshed: (fresh) => fresh && setAdmin(fresh),
      onEnded: () => {
        tokenStore.set(null);
        setAdmin(null);
      },
    });
  }, [setAdmin]);

  // On start: confirm the stored session is still valid (this also refreshes an expired token).
  useEffect(() => {
    if (!admin) return undefined;
    let alive = true;
    api
      .me()
      .then((fresh) => alive && setAdmin({ ...fresh }))
      .catch((err) => {
        // Only a rejected session ends it; a network error keeps the person signed in.
        if (alive && err?.status && err.status !== 0 && [401, 403].includes(err.status) && err.code !== 'PASSWORD_CHANGE_REQUIRED') {
          setAdmin(null);
        }
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (email, password) => {
      const session = await api.login(email, password);
      setAdmin(session.admin);
      return session.admin;
    },
    [setAdmin]
  );

  const logout = useCallback(async () => {
    setAdmin(null); // the UI reacts at once; the server call revokes the refresh cookie
    await api.logout();
  }, [setAdmin]);

  const changePassword = useCallback(
    async (currentPassword, newPassword) => {
      const session = await api.changePassword(currentPassword, newPassword);
      setAdmin(session.admin);
      return session.admin;
    },
    [setAdmin]
  );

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
    () => ({ admin, isSuperAdmin: admin?.role === 'SUPER_ADMIN', login, logout, changePassword, can }),
    [admin, login, logout, changePassword, can]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
