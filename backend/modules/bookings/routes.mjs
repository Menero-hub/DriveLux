import { requireRenter, required } from '../auth/service.mjs';
import { cleanupExpired } from '../../jobs/expire-reservations.mjs';
import { all } from '../../database/connection.mjs';
import { body, send } from '../../http/response.mjs';
import { bookingAccess, createBookingFor, fullBooking } from './service.mjs';
import { handleBookingDetail } from './actions/detail.mjs';
import { handleBookingRebooking } from './actions/rebooking.mjs';
import { handleBookingCancellation } from './actions/cancellation.mjs';
import { handleBookingApproval } from './actions/approval.mjs';
import { handleBookingPayment } from './actions/payment.mjs';
import { handleBookingHandover } from './actions/handover.mjs';
import { handleBookingReviews } from './actions/reviews.mjs';
export async function handleBookingsRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/me/bookings') {
        const u = requireRenter(req);
        cleanupExpired();
        const rows = all('SELECT * FROM bookings WHERE renter_id=? ORDER BY id DESC', u.id);
        return send(res, 200, {
            bookings: rows.map(fullBooking)
        });
    }
    if (method === 'POST' && pathname === '/api/bookings') {
        const u = requireRenter(req), data = await body(req);
        return send(res, 201, {
            booking: createBookingFor(u, data)
        });
    }
    const bMatch = pathname.match(/^\/api\/bookings\/(\d+)(?:\/(.*))?$/);
    if (bMatch) {
        const id = Number(bMatch[1]), action = bMatch[2] || '', u = required(req);
        cleanupExpired();
        const { b, car } = bookingAccess(u, id);
        const context = {
            req, res, method, id, action, u, b, car
        };
        for (const handler of [
            handleBookingDetail, handleBookingRebooking, handleBookingCancellation, handleBookingApproval, handleBookingPayment, handleBookingHandover, handleBookingReviews
        ]) {
            if (await handler(context))
                return true;
        }
    }
    return false;
}
