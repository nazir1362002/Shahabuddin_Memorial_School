import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut, Lock, Menu, X } from 'lucide-react';
import { I18nProvider } from '../i18n/I18nContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { ADMIN_MODULES, GROUP_LABELS, canAccessModule, findModuleForPath } from '../pages/admin/modules.js';
import Badge from '../components/ui/Badge.jsx';
import NoAccess from '../pages/admin/NoAccess.jsx';

/**
 * Admin shell: sidebar, top bar and a "protected-looking" guard.
 * The guard is UI only – real protection is backend authorization (NFR-005).
 * A session that cannot be renewed clears the admin in AuthContext, which sends the person to sign in.
 * The admin UI is English-only; content is still edited in Bangla and English.
 */
function AdminShell() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();
  const { settings } = useSettings();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  if (!admin) return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;

  // A temporary password must be replaced before anything else (the server enforces this too).
  if (admin.mustChangePassword) return <Navigate to="/admin/change-password" replace />;

  const current = findModuleForPath(location.pathname);
  const allowed = canAccessModule(current, admin);

  // Super-only modules are hidden from Content Admins; unassigned content modules are shown locked.
  const visible = ADMIN_MODULES.filter((m) => !(m.superOnly && admin.role !== 'SUPER_ADMIN'));
  const groups = [...new Set(visible.map((m) => m.group))];

  return (
    <div className="admin-shell">
      <a href="#admin-content" className="skip-link">Skip to content</a>

      <aside className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Admin navigation">
        <div className="sidebar__brand">
          <img src={settings.logo} alt="" width="36" height="36" />
          <span>Admin Panel</span>
        </div>
        <nav>
          {groups.map((group) => (
            <div key={group} className="sidebar__group">
              {GROUP_LABELS[group] && <p className="sidebar__heading">{GROUP_LABELS[group]}</p>}
              <ul>
                {visible.filter((m) => m.group === group).map((m) => {
                  const Icon = m.icon;
                  const ok = canAccessModule(m, admin);
                  return (
                    <li key={m.key}>
                      {ok ? (
                        <NavLink to={m.path} end={m.path === '/admin'} className="sidebar__link">
                          <Icon size={18} aria-hidden="true" /> {m.label}
                        </NavLink>
                      ) : (
                        <span className="sidebar__link is-locked" aria-disabled="true" title="Not assigned to your account">
                          <Icon size={18} aria-hidden="true" /> {m.label}
                          <Lock size={14} className="sidebar__lock" aria-label="Locked" />
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <button type="button" className="icon-btn admin-topbar__menu" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
          <Link to="/" className="admin-topbar__site" target="_blank" rel="noreferrer">
            View website <ExternalLink size={14} aria-hidden="true" />
          </Link>
          <div className="admin-topbar__user">
            <span className="admin-topbar__name">{admin.name}</span>
            <Badge tone={admin.role === 'SUPER_ADMIN' ? 'danger' : 'info'}>{admin.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Content Admin'}</Badge>
            <button type="button" className="btn btn--ghost btn--sm" onClick={async () => { await logout(); navigate('/admin/login', { replace: true }); }}>
              <LogOut size={14} aria-hidden="true" /> Sign out
            </button>
          </div>
        </header>

        <main id="admin-content" className="admin-content" tabIndex={-1}>
          {allowed ? <Outlet /> : <NoAccess moduleName={current.label} />}
        </main>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  return (
    <I18nProvider fixedLang="en">
      <AdminShell />
    </I18nProvider>
  );
}
