import { one, run, transaction } from '../../database/connection.mjs';
import { body, fail, send } from '../../http/response.mjs';
import { integer, safeText } from '../../shared/validation.mjs';
import { nowISO } from '../../shared/datetime.mjs';
import { paymentReference } from '../payments/service.mjs';
import { settings } from '../settings/service.mjs';
import { adminAudit } from '../audit/service.mjs';
import { fullBooking } from '../bookings/service.mjs';
export async function handleAdminDisputes(req, res, url, admin) {
    const pathname = url.pathname, method = req.method;
    const resolveDispute = pathname.match(/^\/api\/admin\/bookings\/(\d+)\/resolve$/);
    if (method === 'POST' && resolveDispute) {
        const id = Number(resolveDispute[1]), b = one('SELECT * FROM bookings WHERE id=?', id), d = await body(req);
        if (!b)
            fail(404, 'Không tìm thấy chuyến thuê');
        if (b.status !== 'DISPUTED')
            fail(409, 'Chuyến không ở trạng thái tranh chấp');
        const charge = integer(d.chargeAmount), reason = safeText(d.reason, 1000);
        if (charge < 0 || charge > b.deposit || !reason)
            fail(400, 'Số tiền giải quyết hoặc lý do không hợp lệ');
        transaction(() => {
            run("UPDATE bookings SET status='COMPLETED',completed_at=? WHERE id=?", nowISO(), id);
            run("INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'DEPOSIT_REFUND',?,'PENDING','DEMO')", id, paymentReference('DEPOSIT'), b.deposit - charge);
            run("INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'PAYOUT',?,'PENDING','DEMO')", id, paymentReference('PAYOUT'), Math.round(b.base_price * (1 - settings().commissionPercent / 100)));
        });
        adminAudit(admin, 'DISPUTE_RESOLVED', id, `Phí ${charge}; lý do ${reason}`);
        return send(res, 200, {
            booking: fullBooking(one('SELECT * FROM bookings WHERE id=?', id))
        });
    }
    return false;
}
