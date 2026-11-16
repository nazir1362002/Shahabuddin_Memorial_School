import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Card from '../../components/ui/Card.jsx';
import Button from '../../components/ui/Button.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Academics: primary and secondary sections with classes and subjects (FR-005).
// URL: /academics (first section) or /academics/:sectionId
export default function Academics() {
  const { t, tr } = useI18n();
  const { sectionId } = useParams();
  const navigate = useNavigate();
  useDocumentMeta(t('nav.academicInfo'), t('academics.metaDescription'));

  const state = useAsync(async () => {
    const [sections, classes, subjects] = await Promise.all([
      api.list('academicSections', { publicOnly: true }),
      api.list('classes'),
      api.list('subjects'),
    ]);
    return { sections, classes: classes.sort((a, b) => a.order - b.order), subjects };
  }, []);

  return (
    <>
      <PageBanner title={t('nav.academicInfo')} crumbs={[{ label: t('nav.academics') }, { label: t('nav.academicInfo') }]} />
      <section className="section">
        <div className="container">
          <AsyncView state={state} isEmpty={(d) => d.sections.length === 0}>
            {({ sections, classes, subjects }) => {
              const active = sections.find((s) => s.id === sectionId) || sections[0];
              return (
                <>
                  <Tabs
                    label={t('nav.academicInfo')}
                    active={active.id}
                    onChange={(id) => navigate(`/academics/${id}`)}
                    tabs={sections.map((s) => ({ id: s.id, label: tr(s.name) }))}
                  />
                  <div className="academics">
                    <article>
                      <h2 className="article-title">{tr(active.name)}</h2>
                      <p>{tr(active.description)}</p>
                      <h3 className="subheading">{t('academics.classes')}</h3>
                      <ul className="chip-list">
                        {classes.filter((c) => c.sectionId === active.id).map((c) => <li key={c.id}>{tr(c.name)}</li>)}
                      </ul>
                    </article>
                    <Card as="aside" className="academics__subjects">
                      <h3 className="subheading">{t('academics.subjects')}</h3>
                      <ul className="plain-list">
                        {subjects.filter((s) => s.sectionId === active.id).map((s) => <li key={s.id}>{tr(s.name)}</li>)}
                      </ul>
                      <Button to="/downloads" variant="outline" size="sm">{t('academics.syllabus')}</Button>
                    </Card>
                  </div>
                </>
              );
            }}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
