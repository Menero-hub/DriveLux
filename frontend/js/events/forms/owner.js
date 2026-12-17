import { post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { navigate } from '../../core/navigation.js';
import { closeDialog } from '../../components/modal.js';
import { renderRoute } from '../../core/router.js';
import { vnISO } from '../../shared/datetime.js';
import { getFormPhotos } from '../../pages/owner/photos.js';

export async function submitNewCar(form, data) {
    const images = getFormPhotos(form);
    const payload = {
        ...data,
        images,
        image: images[0] || '',
        instantBook: !!form.querySelector('[name="instantBook"]:checked')
    };
    const { car } = await post('/api/owner/cars', payload);
    toast(`${car.brand} ${car.model} đã gửi chờ duyệt`);
    navigate('/owner?tab=cars');
}

export async function submitEditCarPhotos(form) {
    const images = getFormPhotos(form);
    if (!images.length) throw new Error('Vui lòng chọn ít nhất 1 ảnh xe');
    await post(`/api/owner/cars/${form.dataset.id}/photos`, { images });
    closeDialog();
    toast('Đã cập nhật bộ ảnh xe');
    renderRoute();
}

export async function submitPricing(form, data) {
    await post(`/api/owner/cars/${data.id}/pricing`, {
        ...data, instantBook: !!form.querySelector('[name="instantBook"]:checked')
    });
    closeDialog();
    toast('Đã cập nhật giá và chính sách');
    renderRoute();
}

export async function submitMaintenance(form, data) {
    await post(`/api/owner/cars/${data.id || form.dataset.id}/maintenance`, {
        startAt: vnISO(data.startAt), endAt: vnISO(data.endAt), reason: data.reason
    });
    closeDialog();
    toast('Đã khóa lịch bảo dưỡng');
    renderRoute();
}
