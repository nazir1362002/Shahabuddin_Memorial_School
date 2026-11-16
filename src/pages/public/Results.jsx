import { useMemo, useState } from 'react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { byDateDesc } from '../../utils/format.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import FormField from '../../components/ui/FormField.jsx';
import Button from '../../components/ui/Button.jsx';
import DocumentRow from '../../components/public/DocumentRow.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Result documents: filter by academic year, examination and class (FR-014, FR-015).
// Results are document-based (PDF); there is no individual student lookup in v1.
export const EXAMS = ['half-yearly', 'annual', 'model-test'];

export default function Results() {
  const { t, tr } = useI18n();
  const [filters, setFilters] = useState({ year: '', exam: '', classId: '' });
  useDocumentMeta(t('results.title'), t('results.metaDescription'));

  const state = useAsync(async () => {
    const [documents, classes] = await Promise.all([api.list('documents', { publicOnly: true }), api.list('classes')]);
    return { results: documents.filter((d) => d.kind === 'result').sort(byDateDesc('date')), classes: classes.sort((a, b) => a.order - b.order) };
  }, []);

  const years = useMemo(
    () => [...new Set((state.data?.results || []).map((r) => r.year))].sort().reverse().map((y) => ({ value: y, label: y })),
    [state.data]
  );
  const set = (name) => (e) => setFilters((f) => ({ ...f, [name]: e.target.value }));

  return (
    <>
      <PageBanner title={t('results.title')} crumbs={[{ label: t('nav.academics') }, { label: t('results.title') }]} lead={t('results.lead')} />
      <section className="section">
        <div className="container">
          <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
            <FormField label={t('results.year')} name="year" type="select" value={filters.year} onChange={set('year')} options={years} placeholder={t('common.all')} />
            <FormField label={t('results.exam')} name="exam" type="select" value={filters.exam} onChange={set('exam')} options={EXAMS.map((e) => ({ value: e, label: t(`results.exams.${e}`) }))} placeholder={t('common.all')} />
            <FormField label={t('results.class')} name="classId" type="select" value={filters.classId} onChange={set('classId')} options={(state.data?.classes || []).map((c) => ({ value: c.id, label: tr(c.name) }))} placeholder={t('common.all')} />
            {(filters.year || filters.exam || filters.classId) && (
              <Button variant="ghost" onClick={() => setFilters({ year: '', exam: '', classId: '' })}>{t('common.clear')}</Button>
            )}
          </form>

          <AsyncView state={state} isEmpty={(d) => d.results.length === 0} emptyTitle={t('results.emptyTitle')}>
            {({ results, classes }) => {
              const classById = Object.fromEntries(classes.map((c) => [c.id, c]));
              const shown = results.filter(
                (r) => (!filters.year || r.year === filters.year) && (!filters.exam || r.exam === filters.exam) && (!filters.classId || r.classId === filters.classId)
              );
              if (shown.length === 0) return <p className="muted" role="status">{t('state.noMatches')}</p>;
              return (
                <ul className="doc-list">
                  {shown.map((r) => (
                    <DocumentRow key={r.id} doc={r} meta={`${r.year} · ${t(`results.exams.${r.exam}`)} · ${tr(classById[r.classId]?.name)}`} />
                  ))}
                </ul>
              );
            }}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
