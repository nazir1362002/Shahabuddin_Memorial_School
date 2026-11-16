import { useI18n } from '../../i18n/I18nContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { usePage } from '../../hooks/usePage.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Card from '../../components/ui/Card.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Mission and vision (FR-003): two Pages shown side by side.
function Block({ slug }) {
  const { tr } = useI18n();
  const state = usePage(slug);
  return (
    <AsyncView state={state} isEmpty={(d) => !d} rows={2}>
      {(page) => (
        <Card as="article" className="mv-card">
          <h2 className="mv-card__title">{tr(page.title)}</h2>
          <Paragraphs text={tr(page.body)} />
        </Card>
      )}
    </AsyncView>
  );
}

export default function MissionVision() {
  const { t } = useI18n();
  useDocumentMeta(t('nav.missionVision'), t('about.mvDescription'));
  return (
    <>
      <PageBanner title={t('nav.missionVision')} crumbs={[{ label: t('nav.about') }, { label: t('nav.missionVision') }]} />
      <section className="section">
        <div className="container mv-grid">
          <Block slug="mission" />
          <Block slug="vision" />
        </div>
      </section>
    </>
  );
}
