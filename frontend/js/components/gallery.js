import { renderTemplate } from '../core/templates.js';
import { dialogRoot, state } from '../core/state.js';
import { esc } from '../shared/format.js';
import { icon } from '../shared/icons.js';
import { openDialog } from './modal.js';
export function vehicleGallery(car) {
    const images = (Array.isArray(car.images) && car.images.length ? car.images : [
        {
            url: car.image, caption: 'Ảnh xe'
        }
    ]).filter((image, index, all) => image.url && all.findIndex(item => item.url === image.url) === index);
    state.detailGallery = {
        title: `${car.brand} ${car.model}`, images
    };
    const count = Math.min(images.length, 3);
    return renderTemplate("components/gallery/vehicle-gallery-section", {
        "content01": (esc(state.detailGallery.title)), "content02": (count), "content03": (images.slice(0, 3).map((image, index) => `<button class="gallery-image ${index === 0 ? 'gallery-primary' : ''}" data-action="gallery-open" data-index="${index}" aria-label="Xem ảnh ${index + 1}: ${esc(image.caption)}"><img src="${esc(image.url)}" alt="${esc(state.detailGallery.title)} — ${esc(image.caption)}" decoding="async" loading="eager" ${index === 0 ? 'fetchpriority="high"' : ''} /><span class="gallery-caption">${esc(image.caption)}<span>${icon('eye', 17)}</span></span></button>`).join('')), "content04": (icon('car', 16)), "content05": (images.length), "content06": (images.length > 1 ? ' · Các góc chụp khác nhau' : ''), "content07": (icon('grid', 15))
    });
}
export function openGallery(index) {
    const gallery = state.detailGallery;
    if (!gallery?.images.length)
        return;
    state.galleryIndex = Math.max(0, Math.min(gallery.images.length - 1, Number(index) || 0));
    const image = gallery.images[state.galleryIndex];
    openDialog(renderTemplate("components/gallery/open-gallery-section", {
        "content01": (esc(gallery.title)), "content02": (state.galleryIndex + 1), "content03": (gallery.images.length), "content04": (esc(image.url)), "content05": (esc(gallery.title)), "content06": (esc(image.caption)), "content07": (gallery.images.length > 1 ? `<button class="gallery-prev" data-action="gallery-prev" aria-label="Ảnh trước">${icon('left', 22)}</button><button class="gallery-next" data-action="gallery-next" aria-label="Ảnh tiếp theo">${icon('arrow', 22)}</button>` : ''), "content08": (esc(image.caption)), "content09": (gallery.images.length > 1 ? 'Dùng phím ← → hoặc vuốt để chuyển ảnh' : ''), "content10": (gallery.images.map((entry, i) => `<button data-action="gallery-select" data-index="${i}" class="gallery-thumbnail ${i === state.galleryIndex ? 'active' : ''}" aria-label="Ảnh ${i + 1}: ${esc(entry.caption)}" aria-pressed="${i === state.galleryIndex}"><img src="${esc(entry.url)}" alt="${esc(entry.caption)}" /></button>`).join(''))
    }), true, 'modal-gallery');
}
export function selectGalleryImage(index) {
    if (!state.galleryOpen || !state.detailGallery?.images.length)
        return;
    const gallery = state.detailGallery;
    state.galleryIndex = (Number(index) + gallery.images.length) % gallery.images.length;
    const image = gallery.images[state.galleryIndex], full = dialogRoot.querySelector('#gallery-full-image');
    full.src = image.url;
    full.alt = `${gallery.title} — ${image.caption}`;
    dialogRoot.querySelector('#gallery-counter').textContent = `${state.galleryIndex + 1} / ${gallery.images.length}`;
    dialogRoot.querySelector('#gallery-caption').textContent = image.caption;
    dialogRoot.querySelectorAll('.gallery-thumbnail').forEach((button, i) => { button.classList.toggle('active', i === state.galleryIndex); button.setAttribute('aria-pressed', String(i === state.galleryIndex)); });
}
