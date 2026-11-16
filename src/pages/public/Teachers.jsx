import { useState } from 'react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { matchesText } from '../../utils/format.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import FormField from '../../components/ui/FormField.jsx';
import TeacherCard from '../../components/public/TeacherCard.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Teacher and staff directory (FR-006).
export default function Teachers() {
  const { t, tr } = useI18n();
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  useDocumentMeta(t('nav.teachers'), t('teachers.metaDescription'));

  const state = useAsync(() => api.list('teachers', { publicOnly: true }), []);

  return (
    <>
      <PageBanner title={t('nav.teachers')} crumbs={[{ label: t('nav.about') }, { label: t('nav.teachers') }]} />
      <section className="section">
        <div className="container">
          <div className="toolbar">
            <Tabs
              label={t('nav.teachers')}
              active={type}
              onChange={setType}
              tabs={[
                { id: 'all', label: t('common.all') },
                { id: 'teacher', label: t('teachers.teachers') },
                { id: 'staff', label: t('teachers.staff') },
              ]}
            />
            <FormField label={t('common.search')} name="q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('teachers.searchPlaceholder')} className="toolbar__search" />
          </div>
          <AsyncView state={state} isEmpty={(d) => d.length === 0}>
            {(list) => {
              const shown = list.filter((x) => (type === 'all' || x.type === type) && matchesText(query, x.name, x.designation));
              return shown.length === 0 ? (
                <p className="muted">{t('state.noMatches')}</p>
              ) : (
                <ul className="card-grid card-grid--4">
                  {shown.map((x) => (
                    <li key={x.id}>
                      <TeacherCard teacher={x} />
                    </li>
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
