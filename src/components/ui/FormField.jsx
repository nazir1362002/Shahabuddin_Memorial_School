import { useId } from 'react';
import { useI18n } from '../../i18n/I18nContext.jsx';

/**
 * Labelled input / textarea / select with inline validation message.
 * `error` is a validator code ('required', 'email' …) translated through "validation.*".
 * type: text | email | tel | password | date | number | textarea | select
 */
export default function FormField({
  label, name, type = 'text', value, onChange, error, required, hint, placeholder, rows = 4, options = [], lang, className = '', ...rest
}) {
  const { t } = useI18n();
  const id = useId();
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const message = error ? (t(`validation.${error}`) === `validation.${error}` ? error : t(`validation.${error}`)) : null;
  const common = {
    id,
    name,
    value: value ?? '',
    onChange,
    required,
    lang, // lets a Bangla-only field use the right font / hyphenation
    'aria-invalid': message ? 'true' : undefined,
    'aria-describedby': [hint && hintId, message && errId].filter(Boolean).join(' ') || undefined,
    ...rest,
  };

  let control;
  if (type === 'textarea') control = <textarea rows={rows} placeholder={placeholder} {...common} />;
  else if (type === 'select')
    control = (
      <select {...common}>
        <option value="">{placeholder || '—'}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  else control = <input type={type} placeholder={placeholder} {...common} />;

  return (
    <div className={`field ${message ? 'field--error' : ''} ${className}`.trim()}>
      <label htmlFor={id} className="field__label">
        {label}
        {required && <span className="field__req" aria-hidden="true"> *</span>}
      </label>
      {control}
      {hint && !message && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {message && (
        <p id={errId} className="field__error" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}
