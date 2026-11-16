import CrudManager from '../../components/admin/CrudManager.jsx';
import { resourceConfig } from './configs.jsx';

// Downloadable academic resources: upload PDFs (FR-031).
export default function DownloadsManager() {
  return <CrudManager config={resourceConfig} />;
}
