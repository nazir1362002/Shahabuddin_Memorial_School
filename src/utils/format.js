// Small helpers shared by pages.

export const STATUS = { DRAFT: 'DRAFT', PUBLISHED: 'PUBLISHED' };

// Split multi-paragraph text on blank lines.
export const paragraphs = (text = '') => String(text).split(/\n{2,}/).filter(Boolean);

export const formatBytes = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

// Case-insensitive match across bilingual { en, bn } objects or strings.
export const matchesText = (query, ...values) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return values.some((v) => {
    if (!v) return false;
    if (typeof v === 'string') return v.toLowerCase().includes(q);
    return Object.values(v).some((s) => String(s).toLowerCase().includes(q));
  });
};

export const PLACEHOLDER_IMG = '/assets/placeholder.jpg';

// Sort comparator: newest first by the given date field.
export const byDateDesc = (field = 'date') => (a, b) => new Date(b[field]) - new Date(a[field]);
