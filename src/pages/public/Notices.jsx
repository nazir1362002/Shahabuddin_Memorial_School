import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Paperclip } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { byDateDesc, matchesText } from '../../utils/format.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Table from '../../components/ui/Table.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Notice board: list, search, filter by category, download attachments (FR-007 – FR-009).
export default function Notices() {
  const { t, tr, fmtDate } = useI18n();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  useDocumentMeta(t('notices.title'), t('notices.metaDescription'));

  const state = useAsync(async () => {
    const [notices, categories] = await Promise.all([api.list('notices', { publicOnly: true }), api.list('noticeCategories')]);
    return { notices: notices.sort(byDateDesc('date')), categories };
  }, []);

  const catOptions = useMemo(
    () => (state.data ? state.data.categories.map((c) => ({ value: c.id, label: tr(c.name) })) : []),
    [state.data, tr]
  );

  return (
    <>
      <PageBanner title={t('notices.title')} crumbs={[{ label: t('notices.title') }]} />
      <section className="section">
        <div className="container">
          <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
            <FormField label={t('common.search')} name="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('notices.searchPlaceholder')} />
            <FormField label={t('notices.category')} name="category" type="select" value={category} onChange={(e) => setCategory(e.target.value)} options={catOptions} placeholder={t('common.all')} />
            {(query || category) && (
              <Button variant="ghost" onClick={() => { setQuery(''); setCategory(''); }}>{t('common.clear')}</Button>
            )}
          </form>

          <AsyncView state={state} isEmpty={(d) => d.notices.length === 0} emptyTitle={t('notices.emptyTitle')}>
            {({ notices, categories }) => {
              const catById = Object.fromEntries(categories.map((c) => [c.id, c]));
              const rows = notices.filter((n) => (!category || n.categoryId === category) && matchesText(query, n.title, n.body));
              if (rows.length === 0) return <p className="muted" role="status">{t('state.noMatches')}</p>;
              return (
                <Table
                  caption={t('notices.title')}
                  rows={rows}
                  columns={[
                    { key: 'date', header: t('notices.date'), className: 'col-date', render: (n) => <time dateTime={n.date}>{fmtDate(n.date)}</time> },
                    {
                      key: 'title',
                      header: t('notices.noticeTitle'),
                      render: (n) => (
                        <Link to={`/notices/${n.id}`} className="table-link">
                          {tr(n.title)}
                        </Link>
                      ),
                    },
                    { key: 'cat', header: t('notices.category'), render: (n) => <Badge tone="info">{tr(catById[n.categoryId]?.name)}</Badge> },
                    {
                      key: 'file',
                      header: t('notices.attachment'),
                      className: 'col-action',
                      render: (n) =>
                        n.attachment ? (
                          <Button href={n.attachment.url} download variant="outline" size="sm" icon={Download} aria-label={`${t('common.download')}: ${tr(n.title)}`}>
                            {t('common.download')}
                          </Button>
                        ) : (
                          <span className="muted"><Paperclip size={14} aria-hidden="true" /> —</span>
                        ),
                    },
                  ]}
                />
              );
            }}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
