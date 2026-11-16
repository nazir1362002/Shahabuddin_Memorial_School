// Badge: tone = neutral | success | warning | danger | info
export default function Badge({ tone = 'neutral', children, className = '' }) {
  return <span className={`badge badge--${tone} ${className}`.trim()}>{children}</span>;
}

const STATUS_TONE = { DRAFT: 'warning', PUBLISHED: 'success', NEW: 'info', REVIEWED: 'neutral', CLOSED: 'neutral' };
const STATUS_LABEL = { DRAFT: 'Draft', PUBLISHED: 'Published', NEW: 'New', REVIEWED: 'Reviewed', CLOSED: 'Closed' };

// Content state badge used in every admin list (SRS §4.3).
export function StatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status] || 'neutral'}>{STATUS_LABEL[status] || status}</Badge>;
}
