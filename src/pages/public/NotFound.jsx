import { useI18n } from '../../i18n/I18nContext.jsx';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import Button from '../../components/ui/Button.jsx';

// 404 – also shown when a detail page id is missing or still a draft.
export default function NotFound() {
  const { t } = useI18n();
  useDocumentMeta(t('notFound.title'));
  return (
    <section className="section">
      <div className="container container--narrow not-found">
        <p className="not-found__code">404</p>
        <h1 className="article-title">{t('notFound.title')}</h1>
        <p>{t('notFound.text')}</p>
        <Button to="/">{t('notFound.home')}</Button>
      </div>
    </section>
  );
}
