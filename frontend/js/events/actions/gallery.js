import { openGallery, selectGalleryImage } from '../../components/gallery.js';
import { state } from '../../core/state.js';
export const galleryActions = {
    'gallery-open': el => openGallery(el.dataset.index),
    'gallery-select': el => selectGalleryImage(el.dataset.index),
    'gallery-prev': () => selectGalleryImage(state.galleryIndex - 1),
    'gallery-next': () => selectGalleryImage(state.galleryIndex + 1)
};
