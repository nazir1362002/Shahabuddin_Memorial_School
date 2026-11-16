import CrudManager from '../../components/admin/CrudManager.jsx';
import { pageConfig } from './configs.jsx';

// Institutional pages edited side by side in English and Bangla (FR-032).
// Used for history, mission, vision, headteacher's message and admission information.
export default function BilingualContentManager() {
  return <CrudManager config={pageConfig} />;
}
