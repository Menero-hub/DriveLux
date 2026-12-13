import { accountRole } from '../../auth/service.mjs';
import { body, fail, send } from '../../../http/response.mjs';
import { createBookingFor } from '../service.mjs';
export async function handleBookingRebooking({ req, res, method, id, action, u, b, car }) {
    if (method === 'POST' && action === 'rebook') {
        if (accountRole(u) !== 'RENTER' || u.id !== b.renter_id)
            fail(403, 'Chỉ người thuê của đơn gốc được đặt lại xe');
        if (b.status !== 'CANCELLED')
            fail(409, 'Chỉ có thể đặt lại đơn đã huỷ');
        const data = await body(req);
        return send(res, 201, {
            booking: createBookingFor(u, {
                carId: b.car_id, startAt: data.startAt, endAt: data.endAt, deliveryMethod: data.deliveryMethod || b.delivery_method, airportId:data.airportId ?? b.airport_id, airportTerminal:data.airportTerminal ?? b.airport_terminal, flightNumber:data.flightNumber ?? '', arrivalAt:data.arrivalAt || null
            }, id)
        });
    }
    return false;
}
