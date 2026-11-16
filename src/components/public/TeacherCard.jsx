import { useI18n } from '../../i18n/I18nContext.jsx';
import Card from '../ui/Card.jsx';

// Teacher / staff profile card: photo, name, designation, short bio.
export default function TeacherCard({ teacher }) {
  const { tr } = useI18n();
  return (
    <Card as="article" className="teacher-card">
      <img src={teacher.photo} alt={tr(teacher.name)} className="teacher-card__photo" loading="lazy" />
      <div className="teacher-card__body">
        <h3 className="teacher-card__name">{tr(teacher.name)}</h3>
        <p className="teacher-card__role">{tr(teacher.designation)}</p>
        <p className="teacher-card__bio">{tr(teacher.bio)}</p>
      </div>
    </Card>
  );
}
