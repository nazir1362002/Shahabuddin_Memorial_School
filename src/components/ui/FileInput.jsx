import { useId, useState } from 'react';
import { Upload, FileText } from 'lucide-react';
import { api } from '../../api/client.js';
import { formatBytes } from '../../utils/format.js';

/**
 * Upload control with client-side type and size validation (SRS §4.3, NFR-014).
 * Phase 7: the chosen file is uploaded at once to POST /api/admin/uploads and the control hands
 * { name, url, size } (the stored file) to onChange. The server validates the type, the real
 * content and the size again, so these checks only give a fast, friendly message.
 *
 * context: the server's upload context for this field (photo | cover | gallery-image | logo |
 *          attachment | document-pdf; see UPLOAD_CONTEXTS in api/endpoints.js)

 * accept: array of extensions, e.g. ['pdf'] or ['jpg','jpeg','png','webp']
 * value:  { name, url, size } | string (image url) | null
 */
// Server answers -> short messages (415 invalidType, 413 tooLarge, 403 no module, 502 storage down).
function uploadMessage(err, accept, maxMB) {
  if (err?.code === 'invalidType') return `This file is not a real ${accept.map((a) => a.toUpperCase()).join(', ')} file.`;
  if (err?.code === 'tooLarge') return `File is too large. Maximum size is ${maxMB} MB.`;
  if (err?.status === 403) return 'Your account cannot upload this kind of file.';
  if (err?.status === 429) return 'Too many uploads. Please wait a moment.';
  if (err?.status === 0) return 'Could not reach the server. Check your connection.';
  return 'The upload failed. Please try again.';
}

export default function FileInput({ label, accept = ['pdf'], maxMB = 5, context, value, onChange, required, hint, error: externalError }) {
  const id = useId();
  const [localError, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  // externalError is a form-level code (e.g. "required") from the parent form.
  const error = localError || (externalError ? 'Choose a file to continue.' : '');
  const isImage = accept.some((a) => ['jpg', 'jpeg', 'png', 'webp'].includes(a));
  const current = typeof value === 'string' ? { name: value.split('/').pop(), url: value } : value;

  const handle = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!accept.includes(ext)) {
      setError(`Only ${accept.map((a) => a.toUpperCase()).join(', ')} files are allowed.`);
      input.value = '';
      return;
    }
    if (file.size > maxMB * 1024 * 1024) {
      setError(`File is too large. Maximum size is ${maxMB} MB.`);
      input.value = '';
      return;
    }
    if (!context) {
      setError('Upload is not set up for this field.');
      input.value = '';
      return;
    }
    setError('');
    setUploading(true);
    try {
      const stored = await api.upload(context, file); // { name, url, size }
      onChange({ name: stored.name || file.name, size: stored.size ?? file.size, url: stored.url });
    } catch (err) {
      setError(uploadMessage(err, accept, maxMB));
    } finally {
      setUploading(false);
      input.value = ''; // so choosing the same file again works
    }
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
          <Upload size={14} aria-hidden="true" /> {uploading ? 'Uploading…' : current ? 'Replace file' : 'Choose file'}
        </label>
        <input id={id} type="file" className="sr-only-input" accept={accept.map((a) => `.${a}`).join(',')} onChange={handle} disabled={uploading} aria-busy={uploading} aria-describedby={`${id}-hint`} />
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
