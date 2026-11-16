import { Download, FileText } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext.jsx';
import { formatBytes } from '../../utils/format.js';
import Button from '../ui/Button.jsx';

// One downloadable Document (result PDF or academic resource).
export default function DocumentRow({ doc, meta }) {
  const { tr, t } = useI18n();
  return (
    <li className="doc-row">
      <FileText size={28} className="doc-row__icon" aria-hidden="true" />
      <div className="doc-row__main">
        <p className="doc-row__title">{tr(doc.title)}</p>
        <p className="doc-row__meta">
          {meta} {doc.file?.size ? `· PDF · ${formatBytes(doc.file.size)}` : ''}
        </p>
      </div>
      <Button href={doc.file?.url} variant="outline" size="sm" icon={Download} download aria-label={`${t('common.download')}: ${tr(doc.title)}`}>
        {t('common.download')}
      </Button>
    </li>
  );
}
