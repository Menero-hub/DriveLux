import { api } from '../../core/api.js';
import { openDialog } from '../../components/modal.js';
import { toast } from '../../components/feedback.js';
import { esc } from '../../shared/format.js';
import { icon } from '../../shared/icons.js';

const MAX_PHOTOS = 4;
const MAX_WIDTH = 780;
const MAX_HEIGHT = 500;
const formPhotoStore = new WeakMap();

export function getFormPhotos(form) {
    return [...(formPhotoStore.get(form) || [])];
}

export function setFormPhotos(form, list) {
    const clean = (Array.isArray(list) ? list : []).filter(Boolean).slice(0, MAX_PHOTOS);
    formPhotoStore.set(form, clean);
    renderFormPhotoPreview(form);
}

function loadImageElement(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
        reader.onload = () => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ'));
            img.src = String(reader.result);
        };
        reader.readAsDataURL(file);
    });
}

async function compressCarPhoto(file) {
    if (!file || !/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
        throw new Error('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP');
    }
    if (file.size > 15 * 1024 * 1024) {
        throw new Error('Ảnh gốc quá lớn (tối đa 15MB mỗi ảnh)');
    }
    const img = await loadImageElement(file);
    const ratio = Math.min(1, MAX_WIDTH / (img.naturalWidth || 1), MAX_HEIGHT / (img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || MAX_WIDTH) * ratio));
    const height = Math.max(1, Math.round((img.naturalHeight || MAX_HEIGHT) * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL('image/webp', 0.74);
    if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.74);
    }
    if (dataUrl.length > 250000) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.58);
    }
    return dataUrl;
}

export function renderFormPhotoPreview(form) {
    const grid = form?.querySelector('[data-photo-preview]');
    if (!grid) return;
    const photos = getFormPhotos(form);
    if (!photos.length) {
        grid.innerHTML = '';
        return;
    }
    grid.innerHTML = photos.map((src, idx) => {
        const displaySrc = (globalThis.__BASE_PATH__ && src.startsWith('/picture/')) ? (globalThis.__BASE_PATH__ + src) : src;
        return `
          <div class="photo-preview-card ${idx === 0 ? 'is-cover' : ''}">
            <img src="${esc(displaySrc)}" alt="Ảnh xe ${idx + 1}" />
            <span class="photo-badge">${idx === 0 ? 'Ảnh đại diện' : `Ảnh ${idx + 1}`}</span>
            <div class="photo-card-actions">
              ${idx > 0 ? `<button type="button" class="photo-action-btn" data-action="photo-make-cover" data-index="${idx}" title="Đặt làm ảnh đại diện">Đặt làm bìa</button>` : ''}
              <button type="button" class="photo-remove-btn" data-action="photo-remove" data-index="${idx}" aria-label="Xóa ảnh">×</button>
            </div>
          </div>
        `;
    }).join('');
}

export async function handlePhotoInputChange(input) {
    const form = input.closest('form');
    if (!form) return;
    const files = [...(input.files || [])];
    input.value = '';
    if (!files.length) return;

    const current = getFormPhotos(form);
    const remaining = MAX_PHOTOS - current.length;
    if (remaining <= 0) {
        toast(`Tối đa ${MAX_PHOTOS} ảnh cho mỗi xe. Hãy xóa bớt ảnh cũ trước.`, true);
        return;
    }
    const selected = files.slice(0, remaining);
    if (files.length > remaining) {
        toast(`Chỉ lấy ${remaining} ảnh đầu tiên (tối đa ${MAX_PHOTOS} ảnh/xe)`);
    }

    try {
        const compressed = [];
        for (const file of selected) {
            compressed.push(await compressCarPhoto(file));
        }
        setFormPhotos(form, [...current, ...compressed]);
    } catch (e) {
        toast(e.message, true);
    }
}

export async function carPhotosDialog(id) {
    const { car } = await api(`/api/cars/${id}`);
    const existing = (car.images || [])
        .map(item => item.url)
        .filter(url => url && !url.includes('/picture/placeholders/'));

    openDialog(`
      <div class="modal-head">
        <span class="preview-badge">${icon('car', 16)} HÌNH ẢNH XE</span>
        <h2>${esc(car.brand)} ${esc(car.model)}</h2>
        <p>Tải lên tối đa 4 ảnh thực tế của xe. Ảnh đầu tiên sẽ hiển thị làm ảnh đại diện.</p>
      </div>
      <form data-form="edit-car-photos" data-id="${car.id}">
        <div class="photo-uploader">
          <label class="photo-dropzone">
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple data-car-photo-input hidden />
            <span class="photo-dropzone-title">+ Chọn thêm ảnh từ máy tính / điện thoại</span>
            <span class="photo-dropzone-sub">Hỗ trợ JPG, PNG, WebP (tối đa 4 ảnh)</span>
          </label>
          <div class="photo-preview-grid" data-photo-preview></div>
        </div>
        <button type="submit" class="btn btn-primary btn-full" style="margin-top:16px">Lưu bộ ảnh xe</button>
      </form>
    `);

    const modalForm = document.querySelector('form[data-form="edit-car-photos"]');
    if (modalForm) setFormPhotos(modalForm, existing);
}

export const photoActions = {
    'owner-car-photos': el => carPhotosDialog(el.dataset.id),
    'photo-remove': el => {
        const form = el.closest('form');
        if (!form) return;
        const idx = Number(el.dataset.index);
        const list = getFormPhotos(form);
        list.splice(idx, 1);
        setFormPhotos(form, list);
    },
    'photo-make-cover': el => {
        const form = el.closest('form');
        if (!form) return;
        const idx = Number(el.dataset.index);
        const list = getFormPhotos(form);
        if (idx > 0 && idx < list.length) {
            const [picked] = list.splice(idx, 1);
            list.unshift(picked);
            setFormPhotos(form, list);
        }
    }
};
