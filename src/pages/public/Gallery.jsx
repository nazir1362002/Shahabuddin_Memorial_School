import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Tabs from '../../components/ui/Tabs.jsx';
import Card from '../../components/ui/Card.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';

// Photo gallery: published albums, filtered by category (FR-011).
export const GALLERY_CATEGORIES = ['sports', 'academic', 'cultural', 'campus'];

export default function Gallery() {
  const { t, tr, fmtNum } = useI18n();
  const [category, setCategory] = useState('all');
  useDocumentMeta(t('gallery.title'), t('gallery.metaDescription'));

  const state = useAsync(async () => {
    const [albums, images] = await Promise.all([api.list('galleryAlbums', { publicOnly: true }), api.publicGalleryImages()]);
    return albums.map((a) => ({ ...a, count: images.filter((i) => i.albumId === a.id).length }));
  }, []);

  return (
    <>
      <PageBanner title={t('gallery.title')} crumbs={[{ label: t('gallery.title') }]} />
      <section className="section">
        <div className="container">
          <Tabs
            label={t('gallery.categories')}
            active={category}
            onChange={setCategory}
            tabs={[{ id: 'all', label: t('common.all') }, ...GALLERY_CATEGORIES.map((c) => ({ id: c, label: t(`gallery.cat.${c}`) }))]}
          />
          <AsyncView state={state} isEmpty={(d) => d.length === 0}>
            {(albums) => {
              const shown = albums.filter((a) => category === 'all' || a.category === category);
              return shown.length === 0 ? (
                <p className="muted">{t('state.noMatches')}</p>
              ) : (
                <ul className="card-grid">
                  {shown.map((a) => (
                    <li key={a.id}>
                      <Card as="article" className="album-card">
                        <Link to={`/gallery/${a.id}`} className="album-card__media" aria-label={tr(a.title)}>
                          <img src={a.cover} alt="" loading="lazy" />
                        </Link>
                        <div className="album-card__body">
                          <h3 className="album-card__title"><Link to={`/gallery/${a.id}`}>{tr(a.title)}</Link></h3>
                          <p className="muted">{t('gallery.photos', { count: fmtNum(a.count) })}</p>
                        </div>
                      </Card>
                    </li>
                  ))}
                </ul>
              );
            }}
          </AsyncView>
        </div>
      </section>
    </>
  );
}
