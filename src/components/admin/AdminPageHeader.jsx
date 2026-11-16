// Title row at the top of every admin screen. `fr` shows the SRS requirement it implements.
export default function AdminPageHeader({ title, description, fr, action }) {
  return (
    <div className="admin-page-header">
      <div>
        <h1 className="admin-page-header__title">{title}</h1>
        {description && <p className="admin-page-header__desc">{description}</p>}
        {fr && <p className="admin-page-header__fr">{fr}</p>}
      </div>
      {action}
    </div>
  );
}
