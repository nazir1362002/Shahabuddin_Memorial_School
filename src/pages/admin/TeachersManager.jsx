import CrudManager from '../../components/admin/CrudManager.jsx';
import { teacherConfig } from './configs.jsx';

// Teachers and staff: CRUD with photo upload (FR-025).
export default function TeachersManager() {
  return <CrudManager config={teacherConfig} />;
}
