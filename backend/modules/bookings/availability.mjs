import { fail } from '../../http/response.mjs';
import { DAY } from '../../config/runtime.mjs';
import { one } from '../../database/connection.mjs';
export function validDates(start, end) {
    const a = Date.parse(start), b = Date.parse(end);
    if (!Number.isFinite(a) || !Number.isFinite(b))
        fail(400, 'Ngày nhận/trả không hợp lệ');
    if (a < Date.now() - 60000)
        fail(400, 'Thời gian nhận xe phải ở tương lai');
    if (b - a < 4 * 3600000)
        fail(400, 'Thời gian thuê tối thiểu là 4 giờ');
    if (b - a > 30 * DAY)
        fail(400, 'Thời gian thuê tối đa 30 ngày');
    return {
        a, b, startAt: new Date(a).toISOString(), endAt: new Date(b).toISOString()
    };
}
export function overlaps(carId, startAt, endAt) { return !!one(`SELECT id FROM bookings WHERE car_id=? AND status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','DISPUTED') AND unixepoch(?) < unixepoch(end_at)+7200 AND unixepoch(?) +7200 > unixepoch(start_at) LIMIT 1`, carId, startAt, endAt) || !!one(`SELECT id FROM maintenance WHERE car_id=? AND unixepoch(?) < unixepoch(end_at)+7200 AND unixepoch(?) +7200 > unixepoch(start_at) LIMIT 1`, carId, startAt, endAt); }
export function availableCar(car, startAt, endAt) {
    return car.status === 'APPROVED' && car.insurance_expiry >= endAt.slice(0, 10) && car.inspection_expiry >= endAt.slice(0, 10) && !overlaps(car.id, startAt, endAt);
}
