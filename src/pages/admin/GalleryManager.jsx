import TabbedManager from '../../components/admin/TabbedManager.jsx';
import { albumConfig, imageConfig } from './configs.jsx';

// Gallery: albums (draft / publish) and the images inside them (FR-027).
export default function GalleryManager() {
  return (
    <TabbedManager
      title="Gallery"
      fr="FR-027"
      tabs={[
        { id: 'albums', label: 'Albums', config: albumConfig },
        { id: 'images', label: 'Images', config: imageConfig },
      ]}
    />
  );
}
