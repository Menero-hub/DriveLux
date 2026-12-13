import { accountRole, isOwnerOf } from '../../auth/service.mjs';
import { body, fail, send } from '../../../http/response.mjs';
import { calculateRefund, paymentReference } from '../../payments/service.mjs';
import { safeText } from '../../../shared/validation.mjs';
import { one, run, transaction } from '../../../database/connection.mjs';
import { adminAudit } from '../../audit/service.mjs';
import { fullBooking } from '../service.mjs';
export async function handleBookingCancellation({ req, res, method, id, action, u, b, car }) {
    if (method === 'GET' && action === 'cancel-preview') {
        if (accountRole(u) === 'ADMIN' && !isOwnerOf(u, car))
            fail(403, 'Quản trị viên không thể huỷ như khách hoặc chủ xe');
        if (![
            'PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED'
        ].includes(b.status))
            fail(400, 'Chuyến không thể huỷ ở trạng thái hiện tại');
        const refundable = isOwnerOf(u, car) ? {
            refund: b.paid_at ? b.total_amount : 0, percent: 100, deposit: b.deposit
        } : calculateRefund(b);
        return send(res, 200, {
            ...refundable, bookingReference: b.reference
        });
    }
    if (method === 'POST' && action === 'cancel') {
        if (accountRole(u) === 'ADMIN' && !isOwnerOf(u, car))
            fail(403, 'Quản trị viên không thể huỷ như khách hoặc chủ xe');
        if (![
            'PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED'
        ].includes(b.status))
            fail(409, 'Chuyến này không thể huỷ');
        const data = await body(req);
        const reason = safeText(data.reason, 250);
        if (!reason)
            fail(400, 'Vui lòng nhập lý do huỷ');
        const renterCancels = u.id === b.renter_id;
        const result = renterCancels ? calculateRefund(b) : {
            refund: b.paid_at ? b.total_amount : 0, percent: 100, deposit: b.deposit
        };
        transaction(() => {
            if (!b.paid_at) run("UPDATE bookings SET payment_status='UNPAID',payment_reported_at=NULL WHERE id=?", id);
            run("UPDATE bookings SET status='CANCELLED',cancellation_reason=?,refunded_amount=? WHERE id=?", reason, result.refund, id);
            run("UPDATE payments SET status='FAILED' WHERE booking_id=? AND type='CHARGE' AND status='PENDING'", id);
            if (b.paid_at && result.refund > 0)
                run("INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'REFUND',?,'PENDING','DEMO')", id, paymentReference('REFUND'), result.refund);
        });
        adminAudit(u, 'BOOKING_CANCELLED', id, reason);
        return send(res, 200, {
            booking: fullBooking(one('SELECT * FROM bookings WHERE id=?', id)), refund: result, refundNote: 'Khoản hoàn chỉ được ghi nhận chờ xử lý, chưa chuyển tiền thật.'
        });
    }
    return false;
}
