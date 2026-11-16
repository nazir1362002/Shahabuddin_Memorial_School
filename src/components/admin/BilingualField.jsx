import FormField from '../ui/FormField.jsx';

/**
 * English and Bangla inputs side by side (FR-032).
 * value = { en, bn }; onChange receives the whole updated object.
 * errors = { en, bn } validator codes.
 */
export default function BilingualField({ label, name, type = 'text', rows = 4, required, value = {}, onChange, errors = {} }) {
  const update = (lang) => (e) => onChange({ en: '', bn: '', ...value, [lang]: e.target.value });
  return (
    <div className="bilingual">
      <FormField label={`${label} – English`} name={`${name}-en`} type={type} rows={rows} lang="en" required={required} value={value.en || ''} onChange={update('en')} error={errors.en} />
      <FormField label={`${label} – বাংলা`} name={`${name}-bn`} type={type} rows={rows} lang="bn" required={required} value={value.bn || ''} onChange={update('bn')} error={errors.bn} />
    </div>
  );
}
