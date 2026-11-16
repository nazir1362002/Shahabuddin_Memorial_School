import { AlertTriangle, Inbox } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';
import Button from './Button.jsx';

// Loading, empty and error states shared by every list (UI rule: all lists need all three).

export function Loading({ rows = 3 }) {
  const { t } = useI18n();
  return (
    <div className="state state--loading" role="status" aria-busy="true">
      <span className="sr-only">{t('state.loading')}</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

export function EmptyState({ title, text, action }) {
  const { t } = useI18n();
  return (
    <div className="state state--empty">
      <Inbox size={32} aria-hidden="true" />
      <p className="state__title">{title || t('state.emptyTitle')}</p>
      {text && <p className="state__text">{text}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ onRetry }) {
  const { t } = useI18n();
  return (
    <div className="state state--error" role="alert">
      <AlertTriangle size={32} aria-hidden="true" />
      <p className="state__title">{t('state.errorTitle')}</p>
      <p className="state__text">{t('state.errorText')}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {t('state.retry')}
        </Button>
      )}
    </div>
  );
}

/**
 * Wraps a useAsync() result:
 *   <AsyncView state={s} isEmpty={(d) => d.length === 0} emptyText="…">{(data) => …}</AsyncView>
 */
export function AsyncView({ state, isEmpty, emptyTitle, emptyText, emptyAction, rows, children }) {
  if (state.loading) return <Loading rows={rows} />;
  if (state.error) return <ErrorState onRetry={state.reload} />;
  if (isEmpty && isEmpty(state.data)) return <EmptyState title={emptyTitle} text={emptyText} action={emptyAction} />;
  return children(state.data);
}
