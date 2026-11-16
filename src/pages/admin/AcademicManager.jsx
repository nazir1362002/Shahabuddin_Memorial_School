import TabbedManager from '../../components/admin/TabbedManager.jsx';
import { sectionConfig, classConfig, subjectConfig } from './configs.jsx';

// Academic information: sections, classes and subjects (FR-028).
export default function AcademicManager() {
  return (
    <TabbedManager
      title="Academic Info"
      fr="FR-028"
      tabs={[
        { id: 'sections', label: 'Sections', config: sectionConfig },
        { id: 'classes', label: 'Classes', config: classConfig },
        { id: 'subjects', label: 'Subjects', config: subjectConfig },
      ]}
    />
  );
}
