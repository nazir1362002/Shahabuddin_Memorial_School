import { useParams } from 'react-router-dom';
import { Calendar, MapPin } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Button from '../../components/ui/Button.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';
import NotFound from './NotFound.jsx';

// One News or Event item. URL: /news/news/:id or /news/event/:id
export default function NewsDetail() {
  const { kind, id } = useParams();
  const { t, tr, fmtDate } = useI18n();
  const entity = kind === 'event' ? 'events' : 'news';
  const state = useAsync(() => api.get(entity, id, { publicOnly: true }), [entity, id]);
  useDocumentMeta(state.data ? tr(state.data.title) : t('news.title'), state.data ? tr(state.data.summary) : undefined);

  if (state.error) return <NotFound />;

  return (
    <>
      <PageBanner title={t('news.title')} crumbs={[{ label: t('news.title'), to: '/news' }, { label: kind === 'event' ? t('news.event') : t('news.news') }]} />
      <section className="section">
        <div className="container container--narrow">
          <AsyncView state={state}>
            {(item) => (
              <article>
                <h2 className="article-title">{tr(item.title)}</h2>
                <p className="article-meta">
                  <span><Calendar size={14} aria-hidden="true" /> <time dateTime={item.eventDate || item.date}>{fmtDate(item.eventDate || item.date)}</time></span>
                  {item.location && <span><MapPin size={14} aria-hidden="true" /> {tr(item.location)}</span>}
                </p>
                <img src={item.image} alt="" className="article-image" />
                <Paragraphs text={tr(item.body)} />
                <p><Button to="/news" variant="ghost">{t('common.back')}</Button></p>
              </article>
            )}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
