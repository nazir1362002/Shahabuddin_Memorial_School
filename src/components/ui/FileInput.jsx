import { useId, useState } from 'react';
import { Upload, FileText } from 'lucide-react';
import { formatBytes } from '../../utils/format.js';

/**
 * Upload control with client-side type and size validation (SRS §4.3, NFR-014).
 * Nothing is uploaded: the file is turned into a local preview URL for the mock.
 * The backend must validate again and store the file securely (Cloudinary or similar).
 *
 * accept: array of extensions, e.g. ['pdf'] or ['jpg','jpeg','png','webp']
 * value:  { name, url, size } | string (image url) | null
 */
export default function FileInput({ label, accept = ['pdf'], maxMB = 5, value, onChange, required, hint, error: externalError }) {
  const id = useId();
  const [localError, setError] = useState('');
  // externalError is a form-level code (e.g. "required") from the parent form.
  const error = localError || (externalError ? 'Choose a file to continue.' : '');
  const isImage = accept.some((a) => ['jpg', 'jpeg', 'png', 'webp'].includes(a));
  const current = typeof value === 'string' ? { name: value.split('/').pop(), url: value } : value;

  const handle = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!accept.includes(ext)) {
      setError(`Only ${accept.map((a) => a.toUpperCase()).join(', ')} files are allowed.`);
      e.target.value = '';
      return;
    }
    if (file.size > maxMB * 1024 * 1024) {
      setError(`File is too large. Maximum size is ${maxMB} MB.`);
      e.target.value = '';
      return;
    }
    setError('');
    onChange({ name: file.name, size: file.size, url: URL.createObjectURL(file) });
  };

  return (
    <div className={`field ${error ? 'field--error' : ''}`}>
      <label htmlFor={id} className="field__label">
        {label}
        {required && <span className="field__req" aria-hidden="true"> *</span>}
      </label>
      <div className="file-input">
        {current?.url && isImage && <img src={current.url} alt="" className="file-input__preview" />}
        {current?.name && !isImage && (
          <p className="file-input__current">
            <FileText size={16} aria-hidden="true" /> {current.name} {current.size ? `(${formatBytes(current.size)})` : ''}
          </p>
        )}
        <label htmlFor={id} className="btn btn--outline btn--sm">
          <Upload size={14} aria-hidden="true" /> {current ? 'Replace file' : 'Choose file'}
        </label>
        <input id={id} type="file" className="sr-only-input" accept={accept.map((a) => `.${a}`).join(',')} onChange={handle} aria-describedby={`${id}-hint`} />
      </div>
      <p id={`${id}-hint`} className="field__hint">
        {hint || `${accept.map((a) => a.toUpperCase()).join(', ')} · max ${maxMB} MB`}
      </p>
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
