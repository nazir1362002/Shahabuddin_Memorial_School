import { Link } from 'react-router-dom';

/**
 * Button / link-button.
 * variant: primary | secondary | accent | outline | ghost | danger
 * Pass `to` for internal links, `href` for external links.
 */
export default function Button({ to, href, variant = 'primary', size = 'md', icon: Icon, children, className = '', ...rest }) {
  const cls = `btn btn--${variant} btn--${size} ${className}`.trim();
  const content = (
    <>
      {Icon && <Icon size={size === 'sm' ? 14 : 16} aria-hidden="true" />}
      {children}
    </>
  );
  if (to) return <Link to={to} className={cls} {...rest}>{content}</Link>;
  if (href) return <a href={href} className={cls} {...rest}>{content}</a>;
  return (
    <button type="button" className={cls} {...rest}>
      {content}
    </button>
  );
}
