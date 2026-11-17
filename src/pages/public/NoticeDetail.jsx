/*import { useParams } from 'react-router-dom';
import { Download, Calendar } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';
import NotFound from './NotFound.jsx';

// Single notice. A DRAFT id is treated as "not found" because only PUBLISHED content is public.
export default function NoticeDetail() {
  const { id } = useParams();
  const { t, tr, fmtDate } = useI18n();
  const state = useAsync(async () => {
    const [notice, categories] = await Promise.all([api.get('notices', id, { publicOnly: true }), api.list('noticeCategories')]);
    return { notice, category: categories.find((c) => c.id === notice.categoryId) };
  }, [id]);

  useDocumentMeta(state.data ? tr(state.data.notice.title) : t('notices.title'), state.data ? tr(state.data.notice.body).slice(0, 150) : undefined);

  if (state.error) return <NotFound />;

  return (
    <>
      <PageBanner title={t('notices.title')} crumbs={[{ label: t('notices.title'), to: '/notices' }, { label: t('notices.detail') }]} />
      <section className="section">
        <div className="container container--narrow">
          <AsyncView state={state}>
            {({ notice, category }) => (
              <article>
                <h2 className="article-title">{tr(notice.title)}</h2>
                <p className="article-meta">
                  <span><Calendar size={14} aria-hidden="true" /> <time dateTime={notice.date}>{fmtDate(notice.date)}</time></span>
                  {category && <Badge tone="info">{tr(category.name)}</Badge>}
                </p>
                <Paragraphs text={tr(notice.body)} />
                {notice.attachment && (
                  <Button href={notice.attachment.url} download icon={Download}>
                    {t('common.download')} ({notice.attachment.name})
                  </Button>
                )}
                <p><Button to="/notices" variant="ghost">{t('common.back')}</Button></p>
              </article>
            )}
          </AsyncView>
        </div>
      </section>
    </>
  );
}*/

import { useParams, Link } from 'react-router-dom';
import {
  Download, Calendar, Tag, Megaphone,
  FileText, Headset, Phone, Mail, MapPin,
  ChevronRight
} from 'lucide-react';

import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { useSettings } from '../../context/SettingsContext.jsx';

import Badge from '../../components/ui/Badge.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';
import NotFound from './NotFound.jsx';

export default function NoticeDetail() {
  const { id } = useParams();
  const { t, tr, fmtDate, lang } = useI18n();
  const { settings } = useSettings();

  const isBn = lang === 'bn';

  const state = useAsync(async () => {
    const [notice, categories, notices] = await Promise.all([
      api.get('notices', id, { publicOnly: true }),
      api.list('noticeCategories'),
      api.list('notices', { publicOnly: true })
    ]);

    return {
      notice,
      category: categories.find(c => c.id === notice.categoryId),
      latest: notices
        .filter(n => n.id !== id)
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 5)
    };
  }, [id]);

  useDocumentMeta(
    state.data ? tr(state.data.notice.title) : t('notices.title'),
    state.data ? tr(state.data.notice.body).slice(0, 150) : undefined
  );

  if (state.error) return <NotFound />;

  return (
    <AsyncView state={state}>
      {({ notice, category, latest }) => {
        const attachment = notice.attachment;
        const isPdf = attachment?.url?.toLowerCase()
          .split('?')[0].endsWith('.pdf');

        return (
          <>
            {/* Notice title banner */}
            <section className="notice-detail-banner">
              <div className="container">
                <div className="notice-detail-banner__content">
                  <h1>{tr(notice.title)}</h1>
                  <p>
                    {isBn ? 'প্রকাশিত হয়েছে' : 'Published on'}{' '}
                    {fmtDate(notice.date)}
                  </p>
                </div>

                <div className="notice-detail-banner__icon">
                  <Megaphone size={38} />
                </div>
              </div>
            </section>

            {/* Notice content and sidebar */}
            <section className="section notice-detail-section">
              <div className="container notice-detail-layout">

                <article className="notice-detail-card">
                  <div className="notice-detail-card__meta">
                    {category && (
                      <Badge tone="info">
                        <Tag size={12} /> {tr(category.name)}
                      </Badge>
                    )}

                    <span className="notice-detail-date">
                      <Calendar size={15} />
                      {fmtDate(notice.date)}
                    </span>
                  </div>

                  <div className="notice-detail-card__body">
                    <div className="notice-detail-description">
                      {tr(notice.body).split('\n').map((paragraph, index) =>
                        paragraph.trim() ? (
                          <p key={index}>{paragraph}</p>
                        ) : null
                      )}
                    </div>

                    {attachment && (
                      <div className="notice-attachment">
                        <div className="notice-attachment__info">
                          <span className="notice-attachment__icon">
                            <FileText size={25} />
                          </span>

                          <div>
                            <strong>
                              {isBn ? 'সংযুক্ত ফাইল' : 'Attachment'}
                            </strong>
                            <p>{attachment.name}</p>
                          </div>
                        </div>

                        <a
                          href={attachment.url}
                          download={attachment.name}
                          className="notice-download"
                        >
                          <Download size={16} />
                          {isBn ? 'ডাউনলোড' : 'Download'}
                        </a>
                      </div>
                    )}

                    {attachment && isPdf && (
                      <div className="notice-pdf-preview">
                        <iframe
                          src={`${attachment.url}#toolbar=1&view=FitH`}
                          title={attachment.name}
                          width="100%"
                          height="650"
                        />
                      </div>
                    )}

                    <Link to="/notices" className="notice-back-link">
                      <ChevronRight size={16} />
                      {isBn ? 'সকল বিজ্ঞপ্তি' : 'Back to all notices'}
                    </Link>
                  </div>
                </article>

                <aside className="notice-detail-sidebar">

                  {/* Latest notices */}
                  <section className="notice-sidebar-card notice-sidebar-card--latest">
                    <div className="notice-sidebar-card__heading">
                      <span><Megaphone size={18} /></span>
                      <h2>{isBn ? 'সর্বশেষ বিজ্ঞপ্তি' : 'Latest Notices'}</h2>
                    </div>

                    <ul className="notice-sidebar-list">
                      {latest.map((item, index) => (
                        <li key={item.id}>
                          <span className={`notice-sidebar-dot notice-sidebar-dot--${index % 5}`} />
                          <Link to={`/notices/${item.id}`}>
                            {tr(item.title)}
                          </Link>
                        </li>
                      ))}
                    </ul>

                    <Link to="/notices" className="notice-sidebar-viewall">
                      {isBn ? 'সকল বিজ্ঞপ্তি দেখুন' : 'View all notices'}
                      <ChevronRight size={15} />
                    </Link>
                  </section>

                  {/* Contact information */}
                  <section className="notice-sidebar-card notice-sidebar-card--help">
                    <div className="notice-sidebar-card__heading">
                      <span><Headset size={18} /></span>
                      <h2>{isBn ? 'সাহায্য প্রয়োজন?' : 'Need Help?'}</h2>
                    </div>

                    <div className="notice-contact-list">
                      {settings.phone && (
                        <div>
                          <span className="notice-contact-icon">
                            <Phone size={17} />
                          </span>
                          <p>
                            <small>{isBn ? 'ফোন' : 'PHONE'}</small>
                            <a href={`tel:${settings.phone}`}>
                              {settings.phone}
                            </a>
                          </p>
                        </div>
                      )}

                      {settings.email && (
                        <div>
                          <span className="notice-contact-icon">
                            <Mail size={17} />
                          </span>
                          <p>
                            <small>EMAIL</small>
                            <a href={`mailto:${settings.email}`}>
                              {settings.email}
                            </a>
                          </p>
                        </div>
                      )}

                      {settings.address && (
                        <div>
                          <span className="notice-contact-icon">
                            <MapPin size={17} />
                          </span>
                          <p>
                            <small>{isBn ? 'ঠিকানা' : 'ADDRESS'}</small>
                            {tr(settings.address)}
                          </p>
                        </div>
                      )}
                    </div>
                  </section>

                </aside>
              </div>
            </section>
          </>
        );
      }}
    </AsyncView>
  );
}

