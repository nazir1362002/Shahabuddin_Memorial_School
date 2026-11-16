import { api } from '../api/client.js';
import { useAsync } from './useAsync.js';

// Loads one published institutional Page by slug ("history", "mission", …).
// data is the page, or null when it is missing or still a draft.
export function usePage(slug) {
  return useAsync(async () => {
    const pages = await api.list('pages', { publicOnly: true });
    return pages.find((p) => p.slug === slug) || null;
  }, [slug]);
}
