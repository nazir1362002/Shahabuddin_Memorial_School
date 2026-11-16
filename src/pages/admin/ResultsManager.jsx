import CrudManager from '../../components/admin/CrudManager.jsx';
import { resultConfig } from './configs.jsx';

// Result documents uploaded by year, examination and class (FR-030).
export default function ResultsManager() {
  return <CrudManager config={resultConfig} />;
}
