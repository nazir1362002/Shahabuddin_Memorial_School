import { useParams } from 'react-router-dom';
import { Download, Calendar } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Paragraphs from '../../components/public/Paragraphs.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';
import NotFound from './NotFound.jsx';

// Single notice. A DRAFT id is treated as "not found" because only PUBLISHED content is public.
export default function NoticeDetail() {
  const { id } = useParams();
  const { t, tr, fmtDate } = useI18n();
  const state = useAsync(async () => {
    const [notice, categories] = await Promise.all([api.get('notices', id, { publicOnly: true }), api.list('noticeCategories')]);
    return { notice, category: categories.find((c) => c.id === notice.categoryId) };
  }, [id]);

  useDocumentMeta(state.data ? tr(state.data.notice.title) : t('notices.title'), state.data ? tr(state.data.notice.body).slice(0, 150) : undefined);

  if (state.error) return <NotFound />;

  return (
    <>
      <PageBanner title={t('notices.title')} crumbs={[{ label: t('notices.title'), to: '/notices' }, { label: t('notices.detail') }]} />
      <section className="section">
        <div className="container container--narrow">
          <AsyncView state={state}>
            {({ notice, category }) => (
              <article>
                <h2 className="article-title">{tr(notice.title)}</h2>
                <p className="article-meta">
                  <span><Calendar size={14} aria-hidden="true" /> <time dateTime={notice.date}>{fmtDate(notice.date)}</time></span>
                  {category && <Badge tone="info">{tr(category.name)}</Badge>}
                </p>
                <Paragraphs text={tr(notice.body)} />
                {notice.attachment && (
                  <Button href={notice.attachment.url} download icon={Download}>
                    {t('common.download')} ({notice.attachment.name})
                  </Button>
                )}
                <p><Button to="/notices" variant="ghost">{t('common.back')}</Button></p>
              </article>
            )}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
