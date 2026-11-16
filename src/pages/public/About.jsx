import { useI18n } from '../../i18n/I18nContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { usePage } from '../../hooks/usePage.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// About the school + history (FR-002). Content comes from the "history" Page.
export default function About() {
  const { t, tr } = useI18n();
  const state = usePage('history');
  useDocumentMeta(`${t('nav.history')} | ${tr(state.data?.title) || ''}`, t('about.metaDescription'));

  return (
    <>
      <PageBanner title={t('nav.history')} crumbs={[{ label: t('nav.about') }, { label: t('nav.history') }]} />
      <section className="section">
        <div className="container container--narrow">
          <AsyncView state={state} isEmpty={(d) => !d}>
            {(page) => (
              <article>
                <h2 className="article-title">{tr(page.title)}</h2>
                <img src="/assets/placeholder.jpg" alt="" className="article-image" />
                <Paragraphs text={tr(page.body)} />
              </article>
            )}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
