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
    const PICKUP_GRACE_MS = 30 * 60000;
    const graceDeadlineMs = Date.parse(b.start_at) + PICKUP_GRACE_MS;
    const graceDeadlineIso = new Date(graceDeadlineMs).toISOString();
    const isPastPickup = Date.now() > Date.parse(b.start_at);
    const isInGraceWindow = isPastPickup && Date.now() <= graceDeadlineMs && ['PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED'].includes(b.status);
    const isPastGrace = Date.now() > graceDeadlineMs;
    const isLateOpen = isPastGrace && ['PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED'].includes(b.status);
    const ownerContact = b.ownerContact || {
        fullName: b.car.ownerName || 'Chủ xe DriveLux',
        phone: b.car.ownerPhone || '0900000001',
        email: b.car.ownerEmail || ''
    };
    const actions = [];
    if (owner && (isLateOpen || b.status === 'EXPIRED'))
        actions.push(`<button class="btn btn-success" data-action="reconfirm-pickup" data-id="${b.id}">${icon('key', 17)} Xác nhận nhận xe lại</button>`);
    if (owner && b.status === 'PENDING_OWNER' && !isPastGrace)
        actions.push(`<button class="btn btn-success" data-action="owner-accept" data-id="${b.id}">Chấp nhận yêu cầu</button><button class="btn btn-danger" data-action="owner-reject" data-id="${b.id}">Từ chối</button>`);
    else if (owner && b.status === 'PENDING_OWNER' && isPastGrace)
        actions.push(`<button class="btn btn-danger" data-action="owner-reject" data-id="${b.id}">Từ chối</button>`);
    if (renter && ['PENDING_PAYMENT','CONFIRMED'].includes(b.status) && !b.paid_at && b.payment_status !== 'AWAITING_CONFIRMATION' && !isPastGrace)
        actions.push(`<button class="btn btn-primary" data-action="checkout-payment" data-id="${b.id}">${icon('card', 17)} ${b.payment_selected_at ? 'Đổi phương thức thanh toán' : 'Thanh toán'}</button>`);
    if (renter || (!owner && admin))
        actions.push(`<button class="btn ${isLateOpen ? 'btn-primary' : 'btn-outline'}" data-action="contact-owner" data-id="${b.id}">${icon('phone', 16)} Gọi hỗ trợ · Chủ xe</button>`);
    if (owner && b.renter?.phone)
        actions.push(`<a class="btn btn-outline" href="tel:${esc(b.renter.phone)}">${icon('phone', 16)} Gọi khách thuê</a>`);
    if ((renter || owner) && [
        'PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED'
    ].includes(b.status))
        actions.push(`<button class="btn btn-outline" data-action="cancel-booking" data-id="${b.id}">${icon('x', 16)} Hủy chuyến</button>`);
    if ((renter || owner) && b.paid_at && b.status === 'CONFIRMED' && !isPastGrace && (owner ? !pickup?.owner_confirmed : !pickup?.renter_confirmed))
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
    if (renter && b.status === 'EXPIRED')
        actions.push(link(`/cars/${b.car.id}`, `${icon('refresh', 17)} Đặt chuyến mới`, 'btn btn-outline'));
    const lateNotice = (isLateOpen || b.status === 'EXPIRED')
        ? (owner
            ? `<div class="availability-note" style="margin-top:15px"><strong>Đã quá thời gian nhận xe hơn 30 phút</strong> (hạn ân hạn nhận xe đến ${dateTime(graceDeadlineIso)}). Chủ xe có thể bấm <strong>Xác nhận nhận xe lại</strong> để tự xác nhận bàn giao và bắt đầu chuyến ngay mà không cần chờ khách thao tác lại.</div>`
            : `<div class="error-note" style="margin-top:15px"><strong>Đã quá thời gian nhận xe hơn 30 phút</strong> (hạn ân hạn nhận xe đến ${dateTime(graceDeadlineIso)}). Vui lòng bấm <strong>Gọi hỗ trợ · Chủ xe</strong> (<strong translate="no">${esc(ownerContact.fullName)} · ${esc(ownerContact.phone)}</strong>) để liên lạc trực tiếp với chủ xe và nhờ chủ xe xác nhận nhận xe lại.</div>`)
        : (isInGraceWindow
            ? `<div class="availability-note" style="margin-top:15px"><strong>Đang trong 30 phút ân hạn nhận xe</strong> (đến <strong>${dateTime(graceDeadlineIso)}</strong>). Khách thuê vẫn có thể thanh toán và xác nhận nhận xe trực tiếp trên hệ thống mà chưa cần gọi hỗ trợ.</div>`
            : '');
    const ownerSupportCard = `<div class="portal-card"><h3>Hỗ trợ chuyến đi · Liên hệ chủ xe</h3><p class="small" style="margin:6px 0"><strong translate="no">${esc(ownerContact.fullName)}</strong></p>${ownerContact.phone ? `<p class="muted small" translate="no" style="margin:4px 0">${icon('phone', 14)} <a href="tel:${esc(ownerContact.phone)}" class="text-link">${esc(ownerContact.phone)}</a></p>` : ''}${ownerContact.email ? `<p class="muted small" translate="no" style="margin:4px 0">${icon('mail', 14)} <a href="mailto:${esc(ownerContact.email)}" class="text-link">${esc(ownerContact.email)}</a></p>` : ''}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${ownerContact.phone ? `<a class="btn btn-primary btn-small" href="tel:${esc(ownerContact.phone)}">${icon('phone', 15)} Gọi hỗ trợ</a>` : ''}<button type="button" class="btn btn-outline btn-small" data-action="contact-owner" data-id="${b.id}">Chi tiết liên hệ</button></div></div>`;
    const html = renderTemplate("pages/bookings/booking-page", {
        "paymentPanel": paymentPanel(b,{renter,owner,admin}), "currencyBox": currencyBox(b.id), "ownerSupportCard": ownerSupportCard,
        "renterPhoneContent": b.renter.phone ? `<p class="muted small" translate="no">${icon('phone', 13)} <a href="tel:${esc(b.renter.phone)}" class="text-link">${esc(b.renter.phone)}</a></p>` : '',
        "airportInfo": b.delivery_method === 'AIRPORT' ? `<div class="airport-booking-summary"><strong>${icon('pin',16)} ${esc(b.airport_name)} · ${esc(b.airport_terminal)}</strong><p>${esc(b.airport_meeting_point)}</p>${b.flight_number ? `<p>Mã chuyến bay: <strong>${esc(b.flight_number)}</strong></p>` : ''}${b.arrival_at ? `<p>Giờ hạ cánh: ${dateTime(b.arrival_at)}</p>` : ''}<p class="muted small">Giao và nhận lại xe tại cùng sân bay. Phí đã được lưu cùng đơn thuê.</p></div>` : '',
        "linkContent": (link(admin ? '/admin?tab=bookings' : owner ? '/owner?tab=bookings' : '/account?tab=bookings', `${icon('left', 15)} ${admin ? 'Quản lý đơn thuê' : owner ? 'Yêu cầu thuê xe' : 'Chuyến đi của tôi'}`)), "iconArrow": (icon('arrow', 12)), "escContent": (esc(b.reference)), "escContent4": (esc(b.reference)), "dateTimeContent": (dateTime(b.created_at + 'Z')), "statusBadgeContent": (statusBadge(b.status)), "imageCarContent": (imageCar(b.car)), "escContent8": (esc(b.car.category)), "bookingCarContent": (bookingCar(b)), "iconPin": (icon('pin', 14)), "escContent11": (esc(b.car.location)), "timelineStatusContent": (timelineStatus(b.status)), "dateTimeContent13": (dateTime(b.start_at)), "dateTimeContent14": (dateTime(b.end_at)), "content15": (b.delivery_method === 'AIRPORT' ? 'Giao xe tại sân bay' : b.delivery_method === 'DELIVERY' ? 'Giao xe tận nơi' : 'Nhận tại điểm hẹn'), "escContent16": (esc(b.car.ownerName)), "content17": (actions.length ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">${actions.join('')}</div>` : '<p class="muted small">Hiện không có thao tác cần thực hiện.</p>'), "content18": (b.status === 'DISPUTED' ? '<div class="error-note" style="margin-top:15px">Chuyến đang được ghi nhận tranh chấp do phụ thu hoặc vấn đề bàn giao. Chức năng xử lý tranh chấp chuyên sâu cần bổ sung.</div>' : lateNotice), "content19": (!isPastPickup && b.status === 'PENDING_OWNER' ? `<div class="dev-notice" style="margin-top:15px">Chủ xe phải phản hồi trước ${dateTime(b.owner_deadline)}.</div>` : ''), "content20": (!isPastPickup && b.status === 'PENDING_PAYMENT' ? `<div class="dev-notice" style="margin-top:15px">Thời hạn thanh toán: ${dateTime(b.payment_deadline)}.</div>` : ''), "content21": (!isPastPickup && b.status === 'CONFIRMED' ? `<div class="dev-notice" style="margin-top:15px">Khi nhận xe: chủ xe phải đối chiếu giấy phép lái xe trước khi hai bên xác nhận biên bản.</div>` : ''), "content22": (b.inspections.length ? b.inspections.map(i => `<p class="small" style="margin:10px 0">${badge(i.type === 'PICKUP' ? 'Biên bản nhận' : 'Biên bản trả', 'blue')} Số km: ${i.mileage} · Mức nhiên liệu/pin: ${i.fuel}% · ${i.owner_confirmed ? 'Chủ xe đã ký' : 'Chờ chủ xe'} · ${i.renter_confirmed ? 'Khách đã ký' : 'Chờ khách'}</p>`).join('') : '<p class="muted small">Chưa có biên bản bàn giao.</p>'), "content23": (b.payments.length ? b.payments.map(p => `<div class="price-line" style="margin:9px 0"><span>${esc(({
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
    const extraChecks = pickup && isOwner
        ? `<label class="checkbox-line"><input type="checkbox" name="licenseChecked" required /> Tôi đã kiểm tra giấy phép lái xe bản gốc hoặc VNeID của khách, khớp hồ sơ đã duyệt.</label>`
        : (!pickup && isOwner
            ? `<label class="checkbox-line"><input type="checkbox" name="ownerSelfConfirm" /> Tự xác nhận đã nhận lại xe trực tiếp từ khách (hoàn tất trả xe ngay không cần chờ khách bấm xác nhận).</label>`
            : '');
    openDialog(renderTemplate("pages/bookings/inspection-dialog", {
        "iconDoc": (icon('doc', 15)), "content02": (pickup ? 'Bàn giao nhận xe' : 'Biên bản trả xe'), "id": (id), "type": (type), "content05": extraChecks, "iconCheck": (icon('check', 16))
    }));
}
export async function reconfirmPickupDialog(id) {
    try {
        const { booking: b } = await api(`/api/bookings/${Number(id)}`);
        const pickup = b.inspections.find(i => i.type === 'PICKUP');
        const method = b.payment_method === 'BANK_TRANSFER' ? 'BANK_TRANSFER' : 'CASH';
        openDialog(`<div class="modal-head"><span class="preview-badge">${icon('key', 15)} CHỦ XE TỰ XÁC NHẬN</span><h2>Xác nhận nhận xe lại</h2><p>Dùng khi chuyến đã quá thời gian nhận xe hoặc hết hạn giữ lịch. Chủ xe tự xác nhận bàn giao để kích hoạt chuyến đi ngay.</p></div>
<form data-form="reconfirm-pickup" data-id="${b.id}">
<div class="availability-note" style="margin-bottom:14px"><strong>${esc(b.car.brand)} ${esc(b.car.model)}</strong> · Mã <strong translate="no">${esc(b.reference)}</strong><br/>Khách thuê: <strong translate="no">${esc(b.renter.fullName)}</strong>${b.renter.phone ? ` (<span translate="no">${esc(b.renter.phone)}</span>)` : ''} · Tổng đơn: <strong>${money(b.total_amount)}</strong></div>
<div class="form-grid">
<div class="field-group"><label class="label">Số km trên đồng hồ</label><input name="mileage" type="number" min="0" class="field" required value="${pickup ? pickup.mileage : 0}" placeholder="Ví dụ: 12500" /></div>
<div class="field-group"><label class="label">Mức nhiên liệu / pin (%)</label><input name="fuel" type="number" min="0" max="100" value="${pickup ? pickup.fuel : 100}" class="field" required /></div>
</div>
${b.paid_at ? `<div class="dev-notice" style="margin-bottom:12px">Đơn đã ghi nhận thanh toán đủ <strong>${money(b.total_amount)}</strong>.</div>` : `<div class="field-group"><label class="label">Hình thức thu tiền khi nhận xe</label><select name="paymentMethod" class="field"><option value="CASH" ${method === 'CASH' ? 'selected' : ''}>Tiền mặt trực tiếp</option><option value="BANK_TRANSFER" ${method === 'BANK_TRANSFER' ? 'selected' : ''}>Chuyển khoản ngân hàng</option></select></div><label class="checkbox-line"><input type="checkbox" name="paymentReceived" required /> Tôi xác nhận đã nhận đủ <strong>${money(b.total_amount)}</strong> (tiền thuê, phí và tiền cọc) từ khách thuê.</label>`}
<div class="field-group"><label class="label">Ghi chú bàn giao</label><textarea name="notes" class="field" placeholder="Tình trạng xe, ghi chú nhận xe muộn...">${esc(pickup?.notes || '')}</textarea></div>
<label class="checkbox-line"><input type="checkbox" name="licenseChecked" required /> Tôi đã kiểm tra giấy phép lái xe bản gốc / VNeID của khách và tự xác nhận khách đã nhận xe.</label>
<button type="submit" class="btn btn-success btn-full" style="margin-top:10px">${icon('check', 16)} Xác nhận nhận xe lại ngay</button>
</form>`);
    } catch (e) {
        toast(e.message, true);
    }
}
export async function contactOwnerDialog(id) {
    try {
        const { booking: b } = await api(`/api/bookings/${Number(id)}`);
        const c = b.ownerContact || {
            fullName: b.car.ownerName || 'Chủ xe DriveLux',
            phone: b.car.ownerPhone || '0900000001',
            email: b.car.ownerEmail || ''
        };
        const digits = String(c.phone || '').replace(/\D/g, '');
        openDialog(`<div class="modal-head"><span class="preview-badge">${icon('phone', 15)} GỌI HỖ TRỢ CHUYẾN ĐI</span><h2>Liên hệ trực tiếp chủ xe</h2><p>Mọi yêu cầu hỗ trợ nhận xe, quá giờ nhận xe hoặc thay đổi điểm hẹn sẽ kết nối trực tiếp với chủ xe của chuyến.</p></div>
<div class="portal-card" style="margin:12px 0;padding:16px">
<p class="small muted">Xe thuê · Mã đơn <strong translate="no">${esc(b.reference)}</strong></p>
<h3 style="margin:4px 0 12px">${esc(b.car.brand)} ${esc(b.car.model)}</h3>
<div class="price-line"><span>Chủ xe</span><strong translate="no">${esc(c.fullName)}</strong></div>
${c.phone ? `<div class="price-line"><span>Số điện thoại chủ xe</span><strong translate="no"><a href="tel:${esc(c.phone)}" class="text-link">${esc(c.phone)}</a></strong></div>` : ''}
${c.email ? `<div class="price-line"><span>Email chủ xe</span><strong translate="no"><a href="mailto:${esc(c.email)}" class="text-link">${esc(c.email)}</a></strong></div>` : ''}
</div>
<div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">
${c.phone ? `<a class="btn btn-primary btn-full" href="tel:${esc(c.phone)}">${icon('phone', 17)} Gọi ngay cho chủ xe: ${esc(c.phone)}</a>` : ''}
${digits ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><a class="btn btn-outline btn-full" href="https://zalo.me/${esc(digits)}" target="_blank" rel="noopener">Nhắn Zalo chủ xe</a><button type="button" class="btn btn-outline btn-full" data-action="copy-owner-phone" data-phone="${esc(c.phone)}">Sao chép số ĐT</button></div>` : ''}
${c.email ? `<a class="btn btn-outline btn-full" href="mailto:${esc(c.email)}?subject=${encodeURIComponent('Hỗ trợ chuyến thuê ' + b.reference)}">${icon('mail', 16)} Gửi email cho chủ xe</a>` : ''}
</div>`);
    } catch (e) {
        toast(e.message, true);
    }
}
export function reviewDialog(id) {
    openDialog(renderTemplate("pages/bookings/review-dialog", {
        "id": (id)
    }));
}
