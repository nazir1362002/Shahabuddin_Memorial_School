import { Link } from 'react-router-dom';

// Section heading with an optional "view all" link on the right.
export default function SectionTitle({ title, subtitle, linkTo, linkLabel, as: Tag = 'h2', align = 'left' }) {
  return (
    <div className={`section-title section-title--${align}`}>
      <div>
        <Tag className="section-title__heading">{title}</Tag>
        {subtitle && <p className="section-title__sub">{subtitle}</p>}
      </div>
      {linkTo && (
        <Link to={linkTo} className="section-title__link">
          {linkLabel}
        </Link>
      )}
    </div>
  );
}
