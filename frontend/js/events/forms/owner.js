import { post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { navigate } from '../../core/navigation.js';
import { closeDialog } from '../../components/modal.js';
import { renderRoute } from '../../core/router.js';
import { vnISO } from '../../shared/datetime.js';
export async function submitNewCar(form, data, type) {
    const payload = {
        ...data, instantBook: !!form.querySelector('[name="instantBook"]:checked')
    };
    const { car } = await post('/api/owner/cars', payload);
    toast(`${car.brand} ${car.model} đã gửi chờ duyệt`);
    navigate('/owner?tab=cars');
}
export async function submitPricing(form, data, type) {
    await post(`/api/owner/cars/${data.id}/pricing`, {
        ...data, instantBook: !!form.querySelector('[name="instantBook"]:checked')
    });
    closeDialog();
    toast('Đã cập nhật giá và chính sách');
    renderRoute();
}
export async function submitMaintenance(form, data, type) {
    await post(`/api/owner/cars/${data.id}/maintenance`, {
        startAt: vnISO(data.startAt), endAt: vnISO(data.endAt), reason: data.reason
    });
    closeDialog();
    toast('Đã khóa lịch bảo dưỡng');
    renderRoute();
}
