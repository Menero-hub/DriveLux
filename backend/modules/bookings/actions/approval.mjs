import { isOwnerOf } from '../../auth/service.mjs';
import { body, fail, send } from '../../../http/response.mjs';
import { one, run } from '../../../database/connection.mjs';
import { plusMinutes } from '../../../shared/datetime.mjs';
import { settings } from '../../settings/service.mjs';
import { safeText } from '../../../shared/validation.mjs';
import { adminAudit } from '../../audit/service.mjs';
import { fullBooking } from '../service.mjs';
export async function handleBookingApproval({ req, res, method, id, action, u, b, car }) {
    if (method === 'POST' && action === 'owner-decision') {
        if (!isOwnerOf(u, car))
            fail(403, 'Chỉ chủ xe sở hữu xe được duyệt yêu cầu');
        if (b.status !== 'PENDING_OWNER')
            fail(409, 'Yêu cầu không còn ở trạng thái chờ duyệt');
        const data = await body(req);
        if (![
            'ACCEPT', 'REJECT'
        ].includes(data.decision))
            fail(400, 'Quyết định không hợp lệ');
        if (data.decision === 'ACCEPT')
            run("UPDATE bookings SET status='PENDING_PAYMENT',payment_deadline=? WHERE id=?", plusMinutes(settings().paymentMinutes), id);
        else
            run("UPDATE bookings SET status='REJECTED',cancellation_reason=? WHERE id=?", safeText(data.reason, 250), id);
        adminAudit(u, 'BOOKING_OWNER_DECISION', id, data.decision);
        return send(res, 200, {
            booking: fullBooking(one('SELECT * FROM bookings WHERE id=?', id))
        });
    }
    return false;
}
