
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ChevronDown,
  Menu,
  Phone,
  Mail,
  X,
  BookOpen,
  Target,
  UserRound,
  Users,
  FileText,
  Award,
  Home,
  Info,
  GraduationCap,
  Megaphone,
  Newspaper,
  Images,
} from 'lucide-react';

import { useI18n } from '../../i18n/I18nContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import LangToggle from './LangToggle.jsx';
import Button from '../ui/Button.jsx';

// Main navigation: existing routes are preserved.
const NAV = [
  {
    key: 'home',
    to: '/',
    icon: Home,
  },
  {
    key: 'about',
    icon: Info,
    children: [
      { key: 'history', to: '/about', icon: BookOpen },
      { key: 'missionVision', to: '/about/mission-vision', icon: Target },
      { key: 'headteacher', to: '/about/headteacher-message', icon: UserRound },
      { key: 'teachers', to: '/teachers', icon: Users },
    ],
  },
  {
    key: 'academics',
    icon: GraduationCap,
    children: [
      { key: 'academicInfo', to: '/academics', icon: BookOpen },
      { key: 'results', to: '/results', icon: Award },
      { key: 'downloads', to: '/downloads', icon: FileText },
    ],
  },
  {
    key: 'notices',
    to: '/notices',
    icon: Megaphone,
  },
  {
    key: 'newsEvents',
    to: '/news',
    icon: Newspaper,
  },
  {
    key: 'gallery',
    to: '/gallery',
    icon: Images,
  },
  {
    key: 'contact',
    to: '/contact',
    icon: Phone,
  },
];

export default function Header() {
  const { t, tr } = useI18n();
  const { settings } = useSettings();

  const [open, setOpen] = useState(false);
  const location = useLocation();

  // Close mobile navigation after changing pages.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  return (
    <header className="site-header">

      {/* Top row: school identity and actions */}
      <div className="header-top">
        <div className="container header-top__inner">

          <Link to="/" className="brand" aria-label={tr(settings.schoolName)}>
            <img
              src={settings.logo}
              alt=""
              className="brand__logo"
              width="72"
              height="72"
            />

            <span className="brand__text">
              <span className="brand__name">
                {tr(settings.schoolName)}
              </span>

              {settings.tagline && (
                <span className="brand__tag">
                  {tr(settings.tagline)}
                </span>
              )}
            </span>
          </Link>

          <div className="header-actions">
            <LangToggle />

            <Button
              to="/admission"
              variant="secondary"
              size="sm"
              className="header-actions__cta"
            >
              {t('nav.admission')}
            </Button>

            <button
              type="button"
              className="nav-toggle"
              aria-expanded={open}
              aria-controls="main-nav"
              aria-label={open ? t('nav.closeMenu') : t('nav.openMenu')}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X size={24} /> : <Menu size={24} />}
            </button>
          </div>

        </div>
      </div>

      {/* Bottom row: main navigation */}
      <div className="header-navigation">
        <div className="container header-navigation__inner">

          <nav
            id="main-nav"
            className={`nav ${open ? 'is-open' : ''}`}
            aria-label="Main navigation"
          >
            <ul className="nav__list">
              {NAV.map((item) => {
                const Icon = item.icon;

                return (
                  <li
                    key={item.key}
                    className={`nav__item ${item.children ? 'nav__item--has-sub' : ''
                      }`}
                  >
                    {item.children ? (
                      <>
                        <button
                          type="button"
                          className="nav__link"
                          aria-haspopup="true"
                        >
                          {Icon && <Icon size={17} aria-hidden="true" />}
                          <span>{t(`nav.${item.key}`)}</span>
                          <ChevronDown
                            className="nav__arrow"
                            size={14}
                            aria-hidden="true"
                          />
                        </button>

                        <ul className="nav__sub">
                          {item.children.map((child) => {
                            const Icon = child.icon;

                            return (
                              <li key={child.key}>
                                <NavLink to={child.to} end className="nav__sublink">
                                  {Icon && <Icon size={17} aria-hidden="true" />}
                                  <span>{t(`nav.${child.key}`)}</span>
                                </NavLink>
                              </li>
                            );
                          })}
                        </ul>
                      </>
                    ) : (
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        className="nav__link"
                      >
                        {Icon && <Icon size={17} aria-hidden="true" />}
                        <span>{t(`nav.${item.key}`)}</span>
                      </NavLink>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>

        </div>
      </div>

    </header>
  );
}
