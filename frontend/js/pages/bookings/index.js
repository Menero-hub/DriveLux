import { paymentPanel } from '../payments/index.js';
import { currencyBox, mountCurrencyBoxes } from '../payments/currency.js';
import { state } from '../../core/state.js';
import { notLogged, toast } from '../../components/feedback.js';
import { api } from '../../core/api.js';
import { icon } from '../../shared/icons.js';
import { link, site } from '../../components/navigation.js';
import { renderTemplate } from '../../core/templates.js';
import { esc, imageCar, money } from '../../shared/format.js';
import { dateTime } from '../../shared/datetime.js';
import { badge, statusBadge } from '../../shared/status.js';
import { bookingCar, timelineStatus } from '../../components/booking-card.js';
import { openDialog } from '../../components/modal.js';
export async function bookingPage(id) {
    if (!state.user)
        return notLogged('Chi tiết chuyến thuê');
    const { booking: b, demoPayments } = await api(`/api/bookings/${id}`);
    const owner = ['OWNER', 'ADMIN'].includes(state.user.role) && state.user.id === b.car.ownerId, renter = state.user.role === 'RENTER' && state.user.id === b.renter_id, admin = state.user.role === 'ADMIN';
    const pickup = b.inspections.find(i => i.type === 'PICKUP'), returned = b.inspections.find(i => i.type === 'RETURN');
    const actions = [];
    if (owner && b.status === 'PENDING_OWNER')
        actions.push(`<button class="btn btn-success" data-action="owner-accept" data-id="${b.id}">Chấp nhận yêu cầu</button><button class="btn btn-danger" data-action="owner-reject" data-id="${b.id}">Từ chối</button>`);
    if (renter && ['PENDING_PAYMENT','CONFIRMED'].includes(b.status) && !b.paid_at && b.payment_status !== 'AWAITING_CONFIRMATION')
        actions.push(`<button class="btn btn-primary" data-action="checkout-payment" data-id="${b.id}">${icon('card', 17)} ${b.payment_selected_at ? 'Đổi phương thức thanh toán' : 'Thanh toán'}</button>`);
    if ((renter || owner) && [
        'PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED'
    ].includes(b.status))
        actions.push(`<button class="btn btn-outline" data-action="cancel-booking" data-id="${b.id}">${icon('x', 16)} Hủy chuyến</button>`);
    if ((renter || owner) && b.paid_at && b.status === 'CONFIRMED' && (owner ? !pickup?.owner_confirmed : !pickup?.renter_confirmed))
        actions.push(`<button class="btn btn-dark" data-action="inspection" data-id="${b.id}" data-type="PICKUP" data-owner="${owner}">${icon('key', 17)} ${owner ? 'Xác nhận giao xe' : 'Xác nhận nhận xe'}</button>`);
    if ([
        'ACTIVE', 'RETURN_PENDING'
    ].includes(b.status) && (renter || owner) && (owner ? !returned?.owner_confirmed : !returned?.renter_confirmed))
        actions.push(`<button class="btn btn-dark" data-action="inspection" data-id="${b.id}" data-type="RETURN" data-owner="${owner}">${icon('car', 17)} ${owner ? 'Kiểm tra xe trả' : 'Xác nhận trả xe'}</button>`);
    if (admin && b.status === 'DISPUTED')
        actions.push(`<button class="btn btn-dark" data-action="resolve-dispute" data-id="${b.id}">Giải quyết tranh chấp</button>`);
    if (renter && b.status === 'COMPLETED')
        actions.push(`<button class="btn btn-outline" data-action="review" data-id="${b.id}">${icon('star', 16)} Đánh giá xe</button>`);
    if (renter && b.status === 'CANCELLED')
        actions.push(link(`/cars/${b.car.id}?rebook=${b.id}`, `${icon('refresh', 17)} Đặt lại xe`, 'btn btn-primary'));
    const html = renderTemplate("pages/bookings/booking-page", {
        "paymentPanel": paymentPanel(b,{renter,owner,admin}), "currencyBox": currencyBox(b.id),
        "airportInfo": b.delivery_method === 'AIRPORT' ? `<div class="airport-booking-summary"><strong>${icon('pin',16)} ${esc(b.airport_name)} · ${esc(b.airport_terminal)}</strong><p>${esc(b.airport_meeting_point)}</p>${b.flight_number ? `<p>Mã chuyến bay: <strong>${esc(b.flight_number)}</strong></p>` : ''}${b.arrival_at ? `<p>Giờ hạ cánh: ${dateTime(b.arrival_at)}</p>` : ''}<p class="muted small">Giao và nhận lại xe tại cùng sân bay. Phí đã được lưu cùng đơn thuê.</p></div>` : '',
        "linkContent": (link(admin ? '/admin?tab=bookings' : owner ? '/owner?tab=bookings' : '/account?tab=bookings', `${icon('left', 15)} ${admin ? 'Quản lý đơn thuê' : owner ? 'Yêu cầu thuê xe' : 'Chuyến đi của tôi'}`)), "iconArrow": (icon('arrow', 12)), "escContent": (esc(b.reference)), "escContent4": (esc(b.reference)), "dateTimeContent": (dateTime(b.created_at + 'Z')), "statusBadgeContent": (statusBadge(b.status)), "imageCarContent": (imageCar(b.car)), "escContent8": (esc(b.car.category)), "bookingCarContent": (bookingCar(b)), "iconPin": (icon('pin', 14)), "escContent11": (esc(b.car.location)), "timelineStatusContent": (timelineStatus(b.status)), "dateTimeContent13": (dateTime(b.start_at)), "dateTimeContent14": (dateTime(b.end_at)), "content15": (b.delivery_method === 'AIRPORT' ? 'Giao xe tại sân bay' : b.delivery_method === 'DELIVERY' ? 'Giao xe tận nơi' : 'Nhận tại điểm hẹn'), "escContent16": (esc(b.car.ownerName)), "content17": (actions.length ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">${actions.join('')}</div>` : '<p class="muted small">Hiện không có thao tác cần thực hiện.</p>'), "content18": (b.status === 'DISPUTED' ? '<div class="error-note" style="margin-top:15px">Chuyến đang được ghi nhận tranh chấp do phụ thu hoặc vấn đề bàn giao. Chức năng xử lý tranh chấp chuyên sâu cần bổ sung.</div>' : ''), "content19": (b.status === 'PENDING_OWNER' ? `<div class="dev-notice" style="margin-top:15px">Chủ xe phải phản hồi trước ${dateTime(b.owner_deadline)}.</div>` : ''), "content20": (b.status === 'PENDING_PAYMENT' ? `<div class="dev-notice" style="margin-top:15px">Thời hạn thanh toán: ${dateTime(b.payment_deadline)}.</div>` : ''), "content21": (b.status === 'CONFIRMED' ? `<div class="dev-notice" style="margin-top:15px">Khi nhận xe: chủ xe phải đối chiếu giấy phép lái xe trước khi hai bên xác nhận biên bản.</div>` : ''), "content22": (b.inspections.length ? b.inspections.map(i => `<p class="small" style="margin:10px 0">${badge(i.type === 'PICKUP' ? 'Biên bản nhận' : 'Biên bản trả', 'blue')} Số km: ${i.mileage} · Mức nhiên liệu/pin: ${i.fuel}% · ${i.owner_confirmed ? 'Chủ xe đã ký' : 'Chờ chủ xe'} · ${i.renter_confirmed ? 'Khách đã ký' : 'Chờ khách'}</p>`).join('') : '<p class="muted small">Chưa có biên bản bàn giao.</p>'), "content23": (b.payments.length ? b.payments.map(p => `<div class="price-line" style="margin:9px 0"><span>${esc(({
            CHARGE: 'Ghi nhận thanh toán', REFUND: 'Hoàn tiền', DEPOSIT_REFUND: 'Hoàn tiền cọc', PAYOUT: 'Đối soát chủ xe', SURCHARGE: 'Phụ thu'
        })[p.type] || p.type)} · ${esc(({
            PENDING: 'Đang xử lý', COMPLETED: 'Đã ghi nhận', FAILED: 'Không thành công'
        })[p.status] || p.status)}</span><strong>${money(p.amount)}</strong></div>`).join('') : '<p class="muted small">Chưa phát sinh giao dịch.</p>'), "bRental_days": (b.rental_days), "moneyContent": (money(b.base_price)), "moneyContent26": (money(b.service_fee)), "moneyContent27": (money(b.insurance_fee)), "moneyContent28": (money(b.delivery_fee)), "moneyContent29": (money(b.deposit)), "moneyContent30": (money(b.total_amount)), "content31": (b.refunded_amount ? `<div class="availability-note">Khoản hoàn đang chờ xử lý: ${money(b.refunded_amount)}.</div>` : ''), "escContent32": (esc(b.renter.fullName)), "escContent33": (esc(b.renter.email))
    });
    site(html);
    mountCurrencyBoxes();
}
export function decisionDialog(id, decision, kind = 'owner') { const isAccept = decision === 'ACCEPT' || decision === 'APPROVE'; openDialog(`<div class="modal-head"><span class="preview-badge">${icon('shield', 15)} KIỂM TRA YÊU CẦU</span><h2>${isAccept ? 'Xác nhận phê duyệt' : 'Xác nhận từ chối'}</h2><p>${kind === 'owner' ? 'Thao tác này sẽ thay đổi trạng thái yêu cầu thuê xe.' : 'Thao tác này thay đổi khả năng hiển thị xe trên nền tảng.'}</p></div><form data-form="decision"><input type="hidden" name="id" value="${id}"/><input type="hidden" name="decision" value="${decision}"/><input type="hidden" name="kind" value="${kind}"/>${!isAccept ? `<div class="field-group"><label class="label">Lý do từ chối</label><textarea name="reason" class="field" placeholder="Nhập lý do để thông báo cho bên liên quan"></textarea></div>` : ''}<button type="submit" class="btn ${isAccept ? 'btn-success' : 'btn-danger'} btn-full">${isAccept ? 'Xác nhận duyệt' : 'Xác nhận từ chối'}</button></form>`); }
export async function cancelDialog(id) {
    try {
        const quote = await api(`/api/bookings/${id}/cancel-preview`);
        openDialog(renderTemplate("pages/bookings/cancel-dialog", {
            "quotePercent": (quote.percent), "moneyContent": (money(quote.refund)), "id": (id)
        }));
    }
    catch (e) {
        toast(e.message, true);
    }
}
export function inspectionDialog(id, type, isOwner) {
    const pickup = type === 'PICKUP';
    openDialog(renderTemplate("pages/bookings/inspection-dialog", {
        "iconDoc": (icon('doc', 15)), "content02": (pickup ? 'Bàn giao nhận xe' : 'Biên bản trả xe'), "id": (id), "type": (type), "content05": (pickup && isOwner ? `<label class="checkbox-line"><input type="checkbox" name="licenseChecked" required /> Tôi đã kiểm tra giấy phép lái xe bản gốc hoặc VNeID của khách, khớp hồ sơ đã duyệt.</label>` : ''), "iconCheck": (icon('check', 16))
    }));
}
export function reviewDialog(id) {
    openDialog(renderTemplate("pages/bookings/review-dialog", {
        "id": (id)
    }));
}
