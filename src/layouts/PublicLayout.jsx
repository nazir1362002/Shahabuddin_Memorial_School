import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Header from '../components/public/Header.jsx';
import Footer from '../components/public/Footer.jsx';
import { useI18n } from '../i18n/I18nContext.jsx';
import CursorTrail from '../components/public/CursorTrail.jsx';
// Shell for every public page: skip link, header, page content, footer.
export default function PublicLayout() {
  const { t } = useI18n();
  const { pathname } = useLocation();

  // Start each page at the top when navigating.
  // Keep the effect callback's return value undefined. Returning browser API
  // values here can make React treat them as cleanup functions and crash when
  // the route changes.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="public-shell">
      <a href="#content" className="skip-link">{t('nav.skip')}</a>
      <Header />
      <CursorTrail />
      <main id="content" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
