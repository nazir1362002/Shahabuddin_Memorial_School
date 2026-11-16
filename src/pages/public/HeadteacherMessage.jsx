import { useI18n } from '../../i18n/I18nContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { usePage } from '../../hooks/usePage.js';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Headteacher's message (FR-004).
export default function HeadteacherMessage() {
  const { t, tr } = useI18n();
  const state = usePage('headteacher-message');
  useDocumentMeta(t('nav.headteacher'), t('about.messageDescription'));

  return (
    <>
      <PageBanner title={t('nav.headteacher')} crumbs={[{ label: t('nav.about') }, { label: t('nav.headteacher') }]} />
      <section className="section">
        <div className="container">
          <AsyncView state={state} isEmpty={(d) => !d}>
            {(page) => (
              <div className="message message--page">
                <figure className="message__figure">
                  <img src="/assets/placeholder.jpg" alt={tr(page.author)} className="message__photo" />
                  {page.author && <figcaption>{tr(page.author)}</figcaption>}
                </figure>
                <article>
                  <h2 className="article-title">{tr(page.title)}</h2>
                  <Paragraphs text={tr(page.body)} />
                </article>
              </div>
            )}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
