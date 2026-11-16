import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { api } from '../../api/client.js';
import { useAsync } from '../../hooks/useAsync.js';
import { useDocumentMeta } from '../../hooks/useDocumentMeta.js';
import { useI18n } from '../../i18n/I18nContext.jsx';
import PageBanner from '../../components/ui/PageBanner.jsx';
import Button from '../../components/ui/Button.jsx';
import { AsyncView } from '../../components/ui/StateBlock.jsx';
import NotFound from './NotFound.jsx';

// One album: image grid with a simple full-size viewer.
export default function GalleryAlbum() {
  const { albumId } = useParams();
  const { t, tr } = useI18n();
  const [selected, setSelected] = useState(null);

  const state = useAsync(async () => {
    const [album, images] = await Promise.all([api.get('galleryAlbums', albumId, { publicOnly: true }), api.publicGalleryImages()]);
    return { album, images: images.filter((i) => i.albumId === albumId) };
  }, [albumId]);

  useDocumentMeta(state.data ? tr(state.data.album.title) : t('gallery.title'));

  // Close viewer with Esc.
  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => e.key === 'Escape' && setSelected(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected]);

  if (state.error) return <NotFound />;

  return (
    <>
      <PageBanner title={state.data ? tr(state.data.album.title) : t('gallery.title')} crumbs={[{ label: t('gallery.title'), to: '/gallery' }, { label: state.data ? tr(state.data.album.title) : '…' }]} />
      <section className="section">
        <div className="container">
          <AsyncView state={state} isEmpty={(d) => d.images.length === 0}>
            {({ images }) => (
              <>
                <ul className="photo-grid">
                  {images.map((img) => (
                    <li key={img.id}>
                      <button type="button" className="photo-grid__btn" onClick={() => setSelected(img)} aria-label={tr(img.caption)}>
                        <img src={img.src} alt={tr(img.caption)} loading="lazy" />
                        <span className="photo-grid__caption">{tr(img.caption)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <p><Button to="/gallery" variant="ghost">{t('common.back')}</Button></p>
              </>
            )}
          </AsyncView>
        </div>
      </section>

      {selected && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={tr(selected.caption)} onClick={() => setSelected(null)}>
          <button type="button" className="icon-btn lightbox__close" aria-label={t('common.close')} onClick={() => setSelected(null)} autoFocus>
            <X size={22} aria-hidden="true" />
          </button>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={selected.src} alt={tr(selected.caption)} />
            <figcaption>{tr(selected.caption)}</figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
