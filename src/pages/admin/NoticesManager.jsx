import CrudManager from '../../components/admin/CrudManager.jsx';
import { noticeConfig } from './configs.jsx';

// Notices: list, create, edit, draft / publish, bilingual fields, category, attachment (FR-024, FR-035).
export default function NoticesManager() {
  return <CrudManager config={noticeConfig} />;
}
