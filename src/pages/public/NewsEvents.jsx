import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import NewsCard from '../../components/public/NewsCard.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// News and events (FR-010). Both are PUBLISHED-only and merged into one list.
export default function NewsEvents() {
  const { t } = useI18n();
  const [tab, setTab] = useState('all');
  useDocumentMeta(t('news.title'), t('news.metaDescription'));

  const state = useAsync(async () => {
    const [news, events] = await Promise.all([api.list('news', { publicOnly: true }), api.list('events', { publicOnly: true })]);
    return [
      ...news.map((n) => ({ ...n, kind: 'news' })),
      ...events.map((e) => ({ ...e, kind: 'event' })),
    ].sort((a, b) => new Date(b.eventDate || b.date) - new Date(a.eventDate || a.date));
  }, []);

  return (
    <>
      <PageBanner title={t('news.title')} crumbs={[{ label: t('news.title') }]} />
      <section className="section">
        <div className="container">
          <Tabs
            label={t('news.title')}
            active={tab}
            onChange={setTab}
            tabs={[
              { id: 'all', label: t('common.all') },
              { id: 'news', label: t('news.news') },
              { id: 'event', label: t('news.event') },
            ]}
          />
          <AsyncView state={state} isEmpty={(d) => d.length === 0}>
            {(items) => {
              const shown = items.filter((i) => tab === 'all' || i.kind === tab);
              return shown.length === 0 ? (
                <p className="muted">{t('state.noMatches')}</p>
              ) : (
                <div className="card-grid">
                  {shown.map((i) => <NewsCard key={`${i.kind}-${i.id}`} item={i} />)}
                </div>
              );
            }}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
