import { Router } from 'express';
import {
  albumsEngine,
  imagesEngine,
  publicAlbumWithImages,
} from '../../content/definitions/gallery';
import { publicContentRouter } from './content.routes';

/** /api/gallery: published albums, an album with its images, and images of published albums. */
export const galleryPublicRouter = Router();

galleryPublicRouter.get('/albums/:id', async (req, res) => {
  res.json(await publicAlbumWithImages(req.params.id));
});
galleryPublicRouter.use('/albums', publicContentRouter(albumsEngine));
galleryPublicRouter.use('/images', publicContentRouter(imagesEngine));
