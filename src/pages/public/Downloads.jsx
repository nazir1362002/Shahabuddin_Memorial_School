import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { byDateDesc } from '../../utils/format.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import DocumentRow from '../../components/public/DocumentRow.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Downloadable academic resources (FR-016).
export const RESOURCE_CATEGORIES = ['syllabus', 'routine', 'calendar', 'form', 'other'];

export default function Downloads() {
  const { t } = useI18n();
  const [category, setCategory] = useState('all');
  useDocumentMeta(t('downloads.title'), t('downloads.metaDescription'));

  const state = useAsync(async () => {
    const docs = await api.list('documents', { publicOnly: true });
    return docs.filter((d) => d.kind === 'resource').sort(byDateDesc('date'));
  }, []);

  return (
    <>
      <PageBanner title={t('downloads.title')} crumbs={[{ label: t('nav.academics') }, { label: t('downloads.title') }]} />
      <section className="section">
        <div className="container container--narrow">
          <Tabs
            label={t('downloads.title')}
            active={category}
            onChange={setCategory}
            tabs={[{ id: 'all', label: t('common.all') }, ...RESOURCE_CATEGORIES.map((c) => ({ id: c, label: t(`downloads.cat.${c}`) }))]}
          />
          <AsyncView state={state} isEmpty={(d) => d.length === 0} emptyTitle={t('downloads.emptyTitle')}>
            {(docs) => {
              const shown = docs.filter((d) => category === 'all' || d.category === category);
              return shown.length === 0 ? (
                <p className="muted">{t('state.noMatches')}</p>
              ) : (
                <ul className="doc-list">
                  {shown.map((d) => <DocumentRow key={d.id} doc={d} meta={t(`downloads.cat.${d.category}`)} />)}
                </ul>
              );
            }}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
