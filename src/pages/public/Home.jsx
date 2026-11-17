import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, FileText, GraduationCap, Download, Megaphone, MapPin, Phone, Mail, Calendar, ChevronRight, BusFront,
  Monitor,
  Trophy,
  FlaskConical,
  BookOpen,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';
import { byDateDesc, paragraphs } from '../../utils/format.js';
import HeroSlider from '../../components/public/HeroSlider.jsx';
import NoticeRow from '../../components/public/NoticeRow.jsx';
import NewsCard from '../../components/public/NewsCard.jsx';
import SectionTitle from '../../components/ui/SectionTitle.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Everything the home page needs, published content only (FR-001).
async function loadHome() {
  const published = { publicOnly: true };
  const [notices, categories, news, events, pages, images, sections, classes, teachers] = await Promise.all([
    api.list('notices', published),
    api.list('noticeCategories'),
    api.list('news', published),
    api.list('events', published),
    api.list('pages', published),
    api.publicGalleryImages(),
    api.list('academicSections', published),
    api.list('classes'),
    api.list('teachers', published),
  ]);
  const sectionIds = new Set(sections.map((s) => s.id));
  return {
    notices: notices.sort(byDateDesc('date')),
    categories,
    news: news.map((n) => ({ ...n, kind: 'news' })),
    events: events.map((e) => ({ ...e, kind: 'event' })),
    pages,
    images,
    sectionCount: sections.length,
    classCount: classes.filter((c) => sectionIds.has(c.sectionId)).length,
    teacherCount: teachers.length,
  };
}

const QUICK = [
  { to: '/notices', icon: Bell, key: 'notices' },
  { to: '/results', icon: FileText, key: 'results' },
  { to: '/admission', icon: GraduationCap, key: 'admission' },
  { to: '/downloads', icon: Download, key: 'downloads' },
];
const FACILITIES = [
  {
    icon: BusFront,
    title: { en: 'School Bus', bn: 'স্কুল বাস' },
    description: {
      en: 'Safe and convenient student transportation.',
      bn: 'শিক্ষার্থীদের নিরাপদ ও সুবিধাজনক যাতায়াত ব্যবস্থা।'
    }
  },
  {
    icon: Monitor,
    title: { en: 'Computer Lab', bn: 'কম্পিউটার ল্যাব' },
    description: {
      en: 'Technology-based learning facilities.',
      bn: 'প্রযুক্তিনির্ভর শিক্ষা সুবিধা।'
    }
  },
  {
    icon: Trophy,
    title: { en: 'Sports Field', bn: 'খেলার মাঠ' },
    description: {
      en: 'Space for sports and physical activities.',
      bn: 'খেলাধুলা ও শারীরিক কার্যক্রমের জন্য খোলা মাঠ।'
    }
  },
  {
    icon: FlaskConical,
    title: { en: 'Science Lab', bn: 'বিজ্ঞানাগার' },
    description: {
      en: 'Practical science learning environment.',
      bn: 'ব্যবহারিক বিজ্ঞান শিক্ষার পরিবেশ।'
    }
  },
  {
    icon: BookOpen,
    title: { en: 'Library', bn: 'লাইব্রেরি' },
    description: {
      en: 'A learning space with educational resources.',
      bn: 'বিভিন্ন শিক্ষামূলক বই ও রিসোর্সের সংগ্রহ।'
    }
  }
];
function SchoolImageSlider({ images, tr }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (images.length < 2) return;

    const timer = setInterval(() => {
      setActive((current) => (current + 1) % images.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [images.length]);

  if (!images.length) {
    return (
      <div className="school-slider school-slider--empty">
        <BookOpen size={42} />
        <p>School photographs will appear here.</p>
      </div>
    );
  }

  const current = images[active];

  return (
    <div className="school-slider">
      <img
        key={current.id}
        src={current.src}
        alt={tr(current.caption) || 'School photograph'}
        className="school-slider__image"
        onError={(e) => {
          e.currentTarget.src = '/assets/placeholder.jpg';
        }}
      />

      <div className="school-slider__overlay">
        <span>OUR CAMPUS</span>
        <p>{tr(current.caption || current.title || '')}</p>
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            className="school-slider__arrow school-slider__arrow--prev"
            onClick={() =>
              setActive((active - 1 + images.length) % images.length)
            }
            aria-label="Previous photograph"
          >
            <ArrowLeft size={20} />
          </button>

          <button
            type="button"
            className="school-slider__arrow school-slider__arrow--next"
            onClick={() =>
              setActive((active + 1) % images.length)
            }
            aria-label="Next photograph"
          >
            <ArrowRight size={20} />
          </button>

          <div className="school-slider__dots">
            {images.map((image, index) => (
              <button
                key={image.id}
                type="button"
                className={index === active ? 'is-active' : ''}
                onClick={() => setActive(index)}
                aria-label={`Show photograph ${index + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}


export default function Home() {
  const { t, tr, fmtNum, fmtDate } = useI18n();
  const { settings } = useSettings();
  const state = useAsync(loadHome, []);
  const [feedTab, setFeedTab] = useState('all');

  useDocumentMeta(tr(settings.schoolName), t('home.metaDescription'));

  const data = state.data;

  return (
    <>
      {data && data.notices.length > 0 && (
        <div className="ticker">
          <div className="container ticker__inner">
            <Link to="/notices" className="ticker__label">
              <span className="ticker__live-dot" />
              <Megaphone size={17} aria-hidden="true" />
              <span>{t('home.latest')}</span>
            </Link>
            <div className="ticker__viewport">
              <ul className="ticker__list">
                {data.notices.slice(0, 3).map((n) => (
                  <li key={n.id}>
                    <Link to={`/notices/${n.id}`}>
                      {tr(n.title)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <HeroSlider />

      {/* Quick links overlap the bottom edge of the hero */}
      <section className="container quick-links" aria-label={t('home.quickAccess')}>
        {QUICK.map(({ to, icon: Icon, key }) => (
          <Link key={key} to={to} className="quick-links__item">
            <Icon size={26} aria-hidden="true" />
            <span className="quick-links__label">{t(`home.quick.${key}`)}</span>
            <span className="quick-links__hint">{t(`home.quick.${key}Hint`)}</span>
          </Link>
        ))}
      </section>

      <AsyncView state={state} rows={6}>
        {(d) => {
          const catById = Object.fromEntries(d.categories.map((c) => [c.id, c]));
          const history = d.pages.find((p) => p.slug === 'history');
          const message = d.pages.find((p) => p.slug === 'headteacher-message');
          const now = new Date();
          const upcoming = d.events.filter((e) => new Date(e.eventDate) >= now).sort((a, b) => new Date(a.eventDate) - new Date(b.eventDate)).slice(0, 3);
          const feed = (feedTab === 'news' ? d.news : feedTab === 'event' ? d.events : [...d.news, ...d.events])
            .sort((a, b) => new Date(b.eventDate || b.date) - new Date(a.eventDate || a.date))
            .slice(0, 3);

          return (
            <>
              {/* About Our School and Facilities */}
              <section className="section school-about-section">
                <div className="container">
                  <SectionTitle title="About Our School" />

                  <div className="school-about-layout">

                    {/* Left: Automatic image slider */}
                    <div className="school-about-gallery">
                      <SchoolImageSlider images={d.images} tr={tr} />
                    </div>

                    {/* Right: School facilities */}
                    <div className="school-about-content">
                      <span className="school-about-eyebrow">
                        {t('home.ourFacilities')}
                      </span>

                      <h2>
                        {t('home.facilitiesHeading')}
                      </h2>

                      <p className="school-about-description">
                        {t('home.facilitiesDescription')}
                      </p>

                      <div className="school-facilities-grid">
                        {FACILITIES.map(({ icon: Icon, title, description }) => (
                          <div className="school-facility" key={title.en}>
                            <span className="school-facility__icon">
                              <Icon size={23} />
                            </span>

                            <div>
                              <h3>{tr(title)}</h3>
                              <p>{tr(description)}</p>
                            </div>
                          </div>
                        ))}
                      </div>

                      <Button to="/about" variant="primary">
                        {t('home.learnMore')}
                      </Button>
                    </div>

                  </div>
                </div>
              </section>


              {/* Headteacher's message */}
              {message && (
                <section className="section section--tint">
                  <div className="container message">
                    <img src="/assets/principal.jpg" alt="" className="message__photo" />
                    <div>
                      <SectionTitle title={tr(message.title)} />
                      <p className="message__text">{paragraphs(tr(message.body)).slice(0, 2).join(' ')}</p>
                      {message.author && <p className="message__author">{tr(message.author)}</p>}
                      <Button to="/about/headteacher-message" variant="outline">{t('common.readMore')}</Button>
                    </div>
                  </div>
                </section>
              )}
              {/* Notice Board + Upcoming Events */}
              <section className="section home-updates">
                <div className="container home-split">

                  {/* Notice Board */}
                  <div className="updates-panel updates-panel--notices">
                    <div className="updates-panel__header">
                      <div className="updates-panel__heading">
                        <div className="updates-panel__icon updates-panel__icon--notices">
                          <Megaphone size={23} />
                        </div>
                        <div>
                          <h2>{t('notices.title')}</h2>
                          <p>Stay informed with school announcements</p>
                        </div>
                      </div>

                      <Link to="/notices" className="updates-panel__view">
                        {t('common.viewAll')} →
                      </Link>
                    </div>

                    <ul className="notice-list">
                      {d.notices.slice(0, 6).map((n, i) => (
                        <NoticeRow
                          key={n.id}
                          notice={n}
                          category={catById[n.categoryId]}
                          isNew={i === 0}
                        />
                      ))}
                    </ul>
                  </div>

                  {/* Upcoming Events 
                  <aside
                    className="updates-panel updates-panel--events"
                    aria-label={t('home.upcoming')}
                  >
                    <div className="updates-panel__header">
                      <div className="updates-panel__heading">
                        <div className="updates-panel__icon updates-panel__icon--events">
                          <Calendar size={23} />
                        </div>
                        <div>
                          <h2>{t('home.upcoming')}</h2>
                          <p>Explore what's happening at school</p>
                        </div>
                      </div>
                    </div>

                    {upcoming.length === 0 ? (
                      <p className="muted">{t('home.noUpcoming')}</p>
                    ) : (
                      <ul className="upcoming">
                        {upcoming.map((e) => (
                          <li key={e.id}>
                            <div className="event-date-icon">
                              <Calendar size={20} />
                            </div>

                            <div className="event-content">
                              <Link to={`/news/event/${e.id}`}>
                                {tr(e.title)}
                              </Link>
                              <p className="muted">
                                {fmtDate(e.eventDate)}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </aside>*/}

                  <aside aria-label={t('home.upcoming')}>
                    <SectionTitle title={t('home.upcoming')} as="h2" />

                    {upcoming.length === 0 ? (
                      <p className="muted">{t('home.noUpcoming')}</p>
                    ) : (
                      <ul className="upcoming">
                        {upcoming.map((e, i) => {
                          const eventDate = new Date(e.eventDate);

                          return (
                            <li key={e.id} className="upcoming__item">
                              <Link
                                to={`/news/event/${e.id}`}
                                className="upcoming__link"
                              >
                                <div className={`upcoming__date upcoming__date--${i % 5}`}>
                                  <strong>{fmtNum(eventDate.getDate())}</strong>
                                  <span>
                                    {fmtDate(e.eventDate, { month: 'short' })}
                                  </span>
                                </div>

                                <div className="upcoming__main">
                                  <div className="upcoming__title-wrap">
                                    <span className="upcoming__title">
                                      {tr(e.title)}
                                    </span>
                                  </div>

                                  <span className="upcoming__meta">
                                    <Calendar size={14} />
                                    {fmtDate(e.eventDate)}
                                  </span>

                                  {e.location && (
                                    <span className="upcoming__location">
                                      <MapPin size={13} />
                                      {tr(e.location)}
                                    </span>
                                  )}
                                </div>

                                <ChevronRight
                                  size={20}
                                  className="upcoming__arrow"
                                />
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </aside>



                </div>
              </section>

              {/* News & events with filter tabs */}
              <section className="section section--tint">
                <div className="container">
                  <SectionTitle title={t('news.title')} linkTo="/news" linkLabel={t('common.viewAll')} />
                  <Tabs
                    label={t('news.title')}
                    active={feedTab}
                    onChange={setFeedTab}
                    tabs={[
                      { id: 'all', label: t('common.all') },
                      { id: 'news', label: t('news.news') },
                      { id: 'event', label: t('news.event') },
                    ]}
                  />
                  {feed.length === 0 ? (
                    <p className="muted">{t('state.emptyTitle')}</p>
                  ) : (
                    <div className="card-grid">
                      {feed.map((item) => <NewsCard key={`${item.kind}-${item.id}`} item={item} />)}
                    </div>
                  )}
                </div>
              </section>

              {/* Gallery strip */}
              {d.images.length > 0 && (
                <section className="section">
                  <div className="container">
                    <SectionTitle title={t('gallery.title')} linkTo="/gallery" linkLabel={t('common.viewAll')} />
                    <ul className="photo-strip">
                      {d.images.slice(0, 6).map((img) => (
                        <li key={img.id}>
                          <img src={img.src} alt={tr(img.caption)} loading="lazy" />
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>
              )}
            </>
          );
        }}
      </AsyncView>

      {/* Location + contact */}
      <section className="section section--tint">
        <div className="container location">
          <div>
            <SectionTitle title={t('home.visit')} />
            <ul className="contact-list">
              <li><MapPin size={18} aria-hidden="true" /> <span>{tr(settings.address)}</span></li>
              <li><Phone size={18} aria-hidden="true" /> <a href={`tel:${settings.phone}`}>{settings.phone}</a></li>
              <li><Mail size={18} aria-hidden="true" /> <a href={`mailto:${settings.email}`}>{settings.email}</a></li>
            </ul>
            <Button to="/contact" variant="outline">{t('nav.contact')}</Button>
          </div>
          <Card className="map-box">
            {settings.mapEmbedUrl ? (
              <iframe title={t('contact.mapTitle')} src={settings.mapEmbedUrl} loading="lazy" />
            ) : (
              <div className="map-box__placeholder">
                <MapPin size={30} aria-hidden="true" />
                <p>{t('contact.mapPlaceholder')}</p>
              </div>
            )}
          </Card>
        </div>
      </section>
    </>
  );
}
