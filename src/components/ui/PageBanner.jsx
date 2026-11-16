import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';

// Inner-page header: breadcrumb + title on the green band.
// crumbs = [{ label, to? }] (the current page is the last, without `to`)
export default function PageBanner({ title, crumbs = [], lead }) {
  const { t } = useI18n();
  return (
    <section className="page-banner">
      <div className="container">
        <nav aria-label="Breadcrumb" className="breadcrumb">
          <Link to="/">{t('nav.home')}</Link>
          {crumbs.map((c) => (
            <span key={c.label} className="breadcrumb__item">
              <ChevronRight size={14} aria-hidden="true" />
              {c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}
            </span>
          ))}
        </nav>
        <h1 className="page-banner__title">{title}</h1>
        {lead && <p className="page-banner__lead">{lead}</p>}
      </div>
    </section>
  );
}
