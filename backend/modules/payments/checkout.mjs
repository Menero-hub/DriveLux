import { one, run, transaction } from '../../database/connection.mjs';
import { fail } from '../../http/response.mjs';
import { accountRole, isOwnerOf } from '../auth/service.mjs';
import { bankConfiguration, bookingBank } from './configuration.mjs';
import { safeText } from '../../shared/validation.mjs';
import { nowISO } from '../../shared/datetime.mjs';
import { adminAudit } from '../audit/service.mjs';
const openStatuses = ['PENDING_PAYMENT', 'CONFIRMED'];
export const paymentTimings = ['BEFORE_PICKUP', 'AT_PICKUP'];
export const paymentMethods = ['CASH', 'BANK_TRANSFER'];
export const PICKUP_GRACE_MINUTES = 30;
export const PICKUP_GRACE_MS = PICKUP_GRACE_MINUTES * 60000;
export function paymentSummary(booking) {
    const amount = one("SELECT COALESCE(SUM(amount),0) AS amount FROM payments WHERE booking_id=? AND type='CHARGE' AND status='COMPLETED'", booking.id).amount;
    return {
        status: booking.paid_at ? 'PAID' : booking.payment_status,
        timing: booking.payment_timing, method: booking.payment_method,
        paidAmount: amount, remainingAmount: Math.max(0, booking.total_amount - amount),
        bank: bookingBank(booking), reference: booking.reference,
        selectedAt: booking.payment_selected_at, reportedAt: booking.payment_reported_at,
        note: booking.payment_note
    };
}
function freshBooking(id) {
    const booking = one('SELECT * FROM bookings WHERE id=?', id);
    if (!booking) fail(404, 'Không tìm thấy chuyến thuê');
    return booking;
}
function requireBookingRenter(user, booking) {
    if (accountRole(user) !== 'RENTER' || user.id !== booking.renter_id) fail(403, 'Chỉ người thuê của chuyến được chọn phương thức thanh toán');
}
function assertOpen(booking, { allowLateOwner = false } = {}) {
    if (!openStatuses.includes(booking.status)) fail(409, 'Không thể thanh toán ở trạng thái chuyến hiện tại');
    const effectiveDeadline = booking.payment_deadline
        ? (booking.payment_deadline === booking.start_at ? Date.parse(booking.start_at) + PICKUP_GRACE_MS : Date.parse(booking.payment_deadline))
        : null;
    if (!allowLateOwner && effectiveDeadline !== null && booking.status === 'PENDING_PAYMENT' && effectiveDeadline <= Date.now()) fail(409, 'Đã hết thời hạn thanh toán');
    if (!allowLateOwner && Date.parse(booking.start_at) + PICKUP_GRACE_MS < Date.now()) fail(409, 'Đã quá thời gian nhận xe hơn 30 phút, vui lòng gọi hỗ trợ (liên hệ chủ xe) để chủ xe xác nhận nhận xe lại');
}
export function choosePayment(user, id, data) {
    return transaction(() => {
        const booking = freshBooking(id);
        requireBookingRenter(user, booking);
        assertOpen(booking);
        if (booking.paid_at) fail(409, 'Chuyến đã thanh toán, không thể đổi phương thức');
        if (booking.payment_status === 'AWAITING_CONFIRMATION') fail(409, 'Giao dịch đang chờ đối soát, chưa thể đổi phương thức');
        if (!paymentTimings.includes(data.timing) || !paymentMethods.includes(data.method)) fail(400, 'Thời điểm hoặc phương thức thanh toán không hợp lệ');
        if (data.timing === 'BEFORE_PICKUP' && Date.parse(booking.start_at) <= Date.now()) fail(409, 'Đã đến giờ nhận xe, hãy chọn thanh toán khi nhận xe');
        const samePlan = booking.payment_timing === data.timing && booking.payment_method === data.method && booking.payment_selected_at;
        if (samePlan && (data.method !== 'BANK_TRANSFER' || bookingBank(booking).configured || !bankConfiguration().configured)) return {alreadyProcessed: true};
        const bank = data.method === 'BANK_TRANSFER' ? bankConfiguration() : {};
        const atPickup = data.timing === 'AT_PICKUP';
        run(`UPDATE bookings SET payment_timing=?,payment_method=?,payment_status='UNPAID',payment_selected_at=?,payment_reported_at=NULL,payment_note='',bank_snapshot=?,status=?,payment_deadline=? WHERE id=?`,
            data.timing, data.method, nowISO(), JSON.stringify(bank), atPickup ? 'CONFIRMED' : 'PENDING_PAYMENT', atPickup ? null : booking.start_at, id);
        adminAudit(user, 'PAYMENT_OPTION_SELECTED', id, data.timing + ':' + data.method);
        return {alreadyProcessed: false};
    });
}
export function reportTransfer(user, id, data) {
    return transaction(() => {
        const booking = freshBooking(id);
        requireBookingRenter(user, booking);
        assertOpen(booking);
        if (booking.paid_at || booking.payment_status === 'AWAITING_CONFIRMATION') return {alreadyProcessed: true};
        if (booking.payment_method !== 'BANK_TRANSFER') fail(400, 'Chỉ giao dịch chuyển khoản mới gửi thông báo chuyển tiền');
        const bank = bookingBank(booking);
        if (!bank.configured) fail(409, 'Chưa cấu hình tài khoản nhận chuyển khoản');
        const note = safeText(data.reference, 120);
        if (!note) fail(400, 'Vui lòng nhập mã giao dịch hoặc nội dung chuyển khoản');
        const external = `MANUAL-CHARGE-${id}`;
        run(`INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'CHARGE',?,'PENDING','MANUAL_BANK_TRANSFER')
            ON CONFLICT(external_ref) DO UPDATE SET status='PENDING',provider='MANUAL_BANK_TRANSFER',created_at=datetime('now') WHERE payments.status='FAILED'`, id, external, booking.total_amount);
        run("UPDATE bookings SET payment_status='AWAITING_CONFIRMATION',payment_reported_at=?,payment_note=? WHERE id=?", nowISO(), note, id);
        adminAudit(user, 'TRANSFER_REPORTED', id, 'Awaiting independent receipt verification');
        return {alreadyProcessed: false};
    });
}
export function confirmReceipt(user, id, car, data) {
    return transaction(() => {
        const booking = freshBooking(id);
        if (accountRole(user) !== 'ADMIN' && !isOwnerOf(user, car)) fail(403, 'Chỉ chủ xe của chuyến hoặc quản trị viên được xác nhận đã nhận tiền');
        assertOpen(booking, { allowLateOwner: true });
        if (booking.paid_at) return {alreadyProcessed: true};
        if (!paymentMethods.includes(booking.payment_method) || !booking.payment_timing) fail(409, 'Người thuê chưa chọn phương thức thanh toán');
        if (data.received !== true || !Number.isSafeInteger(data.amount) || data.amount !== booking.total_amount) fail(400, 'Cần xác nhận đã nhận đủ số tiền VND của chuyến');
        if (booking.payment_timing === 'AT_PICKUP' && Date.now() < Date.parse(booking.start_at) - 2 * 3600000) fail(409, 'Chưa đến khung giờ thu tiền khi nhận xe');
        if (booking.payment_method === 'BANK_TRANSFER' && !bookingBank(booking).configured) fail(409, 'Chưa cấu hình tài khoản nhận chuyển khoản');
        run(`INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'CHARGE',?,'COMPLETED',?)
            ON CONFLICT(external_ref) DO UPDATE SET status='COMPLETED',provider=excluded.provider,amount=excluded.amount`, id, `MANUAL-CHARGE-${id}`, booking.total_amount, `MANUAL_${booking.payment_method}`);
        run("UPDATE bookings SET payment_status='PAID',paid_at=?,payment_confirmed_by=?,status='CONFIRMED',payment_deadline=NULL WHERE id=?", nowISO(), user.id, id);
        adminAudit(user, 'PAYMENT_RECEIPT_CONFIRMED', id, `${booking.payment_method}:${booking.total_amount} VND`);
        return {alreadyProcessed: false};
    });
}
export function rejectTransfer(user, id, car, data) {
    return transaction(() => {
        const booking = freshBooking(id);
        if (accountRole(user) !== 'ADMIN' && !isOwnerOf(user, car)) fail(403, 'Chỉ chủ xe của chuyến hoặc quản trị viên được đối soát');
        assertOpen(booking);
        if (booking.payment_status !== 'AWAITING_CONFIRMATION' || booking.paid_at) fail(409, 'Không có giao dịch đang chờ đối soát');
        const reason = safeText(data.reason, 250);
        if (!reason) fail(400, 'Vui lòng nhập lý do chưa xác nhận được tiền');
        run("UPDATE payments SET status='FAILED' WHERE booking_id=? AND type='CHARGE' AND status='PENDING'", id);
        run("UPDATE bookings SET payment_status='UNPAID',payment_note=?,payment_reported_at=NULL WHERE id=?", reason, id);
        adminAudit(user, 'PAYMENT_RECEIPT_REJECTED', id, reason);
    });
}
