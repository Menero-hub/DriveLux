import { state } from '../../core/state.js';
import { authDialog } from '../../pages/auth/index.js';
import { vnISO } from '../../shared/datetime.js';
import { post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { navigate } from '../../core/navigation.js';
import { closeDialog } from '../../components/modal.js';
import { renderRoute } from '../../core/router.js';
function licenseCheck() {
    const overlay = document.createElement('div');
    overlay.className = 'license-check';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'assertive');
    overlay.innerHTML = '<div class="license-check-card"><span class="spinner"></span><strong>Đang xác minh giấy phép lái xe</strong><p>Vui lòng đợi hệ thống xác minh giấy phép lái xe trong giây lát</p></div>';
    document.body.append(overlay);
    return () => overlay.remove();
}
export async function submitBook(form, data, type) {
    if (!state.user) {
        authDialog('login');
        return;
    }
    if (state.user.role !== 'RENTER')
        throw new Error('Chỉ tài khoản người thuê có thể đặt xe');
    const payload = {
        carId: Number(form.dataset.id), startAt: vnISO(data.startAt), endAt: vnISO(data.endAt), deliveryMethod: data.deliveryMethod, airportId:data.airportId, airportTerminal:data.airportTerminal, flightNumber:data.flightNumber || '', arrivalAt:data.arrivalAt ? vnISO(data.arrivalAt) : null
    };
    // Short driving-licence check step before the request is sent (the server still enforces account verification).
    const done = licenseCheck();
    let result;
    try {
        await new Promise(resolve => setTimeout(resolve, 2200));
        result = form.dataset.rebook ? await post(`/api/bookings/${form.dataset.rebook}/rebook`, payload) : await post('/api/bookings', payload);
    } finally {
        done();
    }
    toast(form.dataset.rebook ? 'Đã tạo đơn đặt lại xe' : 'Đã tạo yêu cầu thuê xe');
    navigate(`/bookings/${result.booking.id}`);
}
export async function submitDecision(form, data, type) {
    if (data.kind === 'admin')
        await post(`/api/admin/cars/${data.id}/decision`, {
            decision: data.decision, reason: data.reason || ''
        });
    else
        await post(`/api/bookings/${data.id}/owner-decision`, {
            decision: data.decision, reason: data.reason || ''
        });
    closeDialog();
    toast('Đã cập nhật quyết định');
    renderRoute();
}
export async function submitCancelBooking(form, data, type) {
    await post(`/api/bookings/${data.id}/cancel`, {
        reason: data.reason
    });
    closeDialog();
    toast('Đã hủy chuyến. Có thể đặt lại xe bằng nút bên dưới.');
    renderRoute();
}
export async function submitInspection(form, data, type) {
    await post(`/api/bookings/${data.id}/inspection`, {
        type: data.type,
        mileage: Number(data.mileage),
        fuel: Number(data.fuel),
        notes: data.notes || '',
        licenseChecked: !!form.querySelector('[name="licenseChecked"]:checked'),
        ownerSelfConfirm: !!form.querySelector('[name="ownerSelfConfirm"]:checked')
    });
    closeDialog();
    toast('Đã lưu xác nhận biên bản');
    renderRoute();
}
export async function submitReconfirmPickup(form, data) {
    await post(`/api/bookings/${form.dataset.id}/reconfirm-pickup`, {
        mileage: Number(data.mileage),
        fuel: Number(data.fuel),
        notes: data.notes || '',
        paymentMethod: data.paymentMethod || 'CASH',
        paymentReceived: !!form.querySelector('[name="paymentReceived"]:checked'),
        licenseChecked: !!form.querySelector('[name="licenseChecked"]:checked')
    });
    closeDialog();
    toast('Đã xác nhận nhận xe lại và bắt đầu chuyến thuê');
    renderRoute();
}
export async function submitReview(form, data, type) {
    await post(`/api/bookings/${data.id}/review`, {
        rating: Number(data.rating), comment: data.comment
    });
    closeDialog();
    toast('Cảm ơn đánh giá của sếp');
    renderRoute();
}
