import { send } from '../../../http/response.mjs';
import { fullBooking } from '../service.mjs';
import { demoPayments } from '../../../config/runtime.mjs';
export async function handleBookingDetail({ req, res, method, id, action, u, b, car }) {
    if (method === 'GET' && !action)
        return send(res, 200, {
            booking: fullBooking(b), demoPayments
        });
    return false;
}
