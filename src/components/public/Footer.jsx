import { Link } from 'react-router-dom';
import { Facebook, Youtube, MapPin, Phone, Mail, Clock } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

// Footer: brand + address | quick links | resources | contact + social.
export default function Footer() {
  const { t, tr } = useI18n();
  const { settings } = useSettings();
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <div className="brand--footer">
            <img src={settings.logo} alt="" className="brand__logo" width="44" height="44" />
            <span className="brand--footer">{tr(settings.schoolName)}</span>
          </div>
          {/* <p className="footer-text">{t('footer.about')}</p> */}
        </div>

        <nav aria-label={t('footer.quickLinks')}>
          <h2 className="footer-heading">{t('footer.quickLinks')}</h2>
          <ul className="footer-list">
            <li><Link to="/about">{t('nav.history')}</Link></li>
            <li><Link to="/notices">{t('nav.notices')}</Link></li>
            <li><Link to="/news">{t('nav.newsEvents')}</Link></li>
            <li><Link to="/gallery">{t('nav.gallery')}</Link></li>
            <li><Link to="/teachers">{t('nav.teachers')}</Link></li>
          </ul>
        </nav>

        <nav aria-label={t('footer.resources')}>
          <h2 className="footer-heading">{t('footer.resources')}</h2>
          <ul className="footer-list">
            <li><Link to="/academics">{t('nav.academicInfo')}</Link></li>
            <li><Link to="/results">{t('nav.results')}</Link></li>
            <li><Link to="/downloads">{t('nav.downloads')}</Link></li>
            <li><Link to="/admission">{t('nav.admission')}</Link></li>
            <li><Link to="/contact">{t('nav.contact')}</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className="footer-heading">{t('footer.contact')}</h2>
          <ul className="footer-list footer-list--icons">
            <li><MapPin size={16} aria-hidden="true" /> <span>{tr(settings.address)}</span></li>
            <li><Phone size={16} aria-hidden="true" /> <a href={`tel:${settings.phone}`}>{settings.phone}</a></li>
            <li><Mail size={16} aria-hidden="true" /> <a href={`mailto:${settings.email}`}>{settings.email}</a></li>
            {/* {settings.officeHours && <li><Clock size={16} aria-hidden="true" /> <span>{tr(settings.officeHours)}</span></li>} */}
            {tr(settings.officeHours) && <li><Clock size={16} /> <span>{tr(settings.officeHours)}</span></li>}

          </ul>
          <div className="footer-social">
            {settings.social?.facebook && (
              <a href={settings.social.facebook} aria-label="Facebook" target="_blank" rel="noreferrer"><Facebook size={18} aria-hidden="true" /></a>
            )}
            {settings.social?.youtube && (
              <a href={settings.social.youtube} aria-label="YouTube" target="_blank" rel="noreferrer"><Youtube size={18} aria-hidden="true" /></a>
            )}
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="container footer-bottom__inner">
          <p>{t('footer.copyright', { year, name: tr(settings.schoolName) })}</p>
          <Link to="/admin/login" className="footer-admin-link">{t('footer.adminLogin')}</Link>
        </div>
      </div>
    </footer>
  );
}
