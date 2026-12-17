import { paymentSummary } from '../payments/checkout.mjs';
import { resolveDelivery } from '../airports/service.mjs';
import { carById, carData } from '../vehicles/service.mjs';
import { all, one, run, transaction } from '../../database/connection.mjs';
import { fail } from '../../http/response.mjs';
import { accountRole, isOwnerOf } from '../auth/service.mjs';
import { integer } from '../../shared/validation.mjs';
import { overlaps, validDates } from './availability.mjs';
import { quote } from './pricing.mjs';
import { cleanupExpired } from '../../jobs/expire-reservations.mjs';
import { randomBytes } from 'node:crypto';
import { plusMinutes } from '../../shared/datetime.mjs';
import { settings } from '../settings/service.mjs';
export function fullBooking(row) {
    const car = carById(row.car_id);
    const carObj = carData(car);
    const renter = one('SELECT full_name,email,phone FROM users WHERE id=?', row.renter_id);
    const inspections = all('SELECT * FROM inspections WHERE booking_id=? ORDER BY id', row.id);
    const payments = all('SELECT id,type,amount,status,provider,created_at FROM payments WHERE booking_id=? ORDER BY id DESC', row.id);
    return {
        ...row, paymentSummary: paymentSummary(row), car: carObj, ownerContact: {
            fullName: carObj.ownerName || 'Chủ xe DriveLux',
            phone: carObj.ownerPhone || '0900000001',
            email: carObj.ownerEmail || ''
        }, renter: {
            fullName: renter.full_name, email: renter.email, phone: renter.phone
        }, inspections, payments
    };
}
export function bookingAccess(u, id) {
    const b = one('SELECT * FROM bookings WHERE id=?', id);
    if (!b)
        fail(404, 'Không tìm thấy chuyến thuê');
    const car = carById(b.car_id);
    if (accountRole(u) !== 'ADMIN' && !(accountRole(u) === 'RENTER' && u.id === b.renter_id) && !isOwnerOf(u, car))
        fail(403, 'Không có quyền truy cập chuyến thuê này');
    return {
        b, car
    };
}
export function createBookingFor(u, data, rebookOf = null) {
    if (accountRole(u) !== 'RENTER')
        fail(403, 'Chỉ tài khoản người thuê được phép đặt xe');
    if (!u.verified)
        fail(403, 'Tài khoản cần được xác minh giấy phép lái xe trước khi đặt xe');
    const car = carById(integer(data.carId));
    if (car?.owner_id === u.id) fail(403, 'Không thể đặt thuê xe của chính tài khoản này');
    if (!car || car.status !== 'APPROVED')
        fail(404, 'Xe không khả dụng');
    const { startAt, endAt } = validDates(data.startAt, data.endAt);
    if (car.insurance_expiry < endAt.slice(0, 10) || car.inspection_expiry < endAt.slice(0, 10))
        fail(409, 'Giấy tờ xe không còn hiệu lực đến cuối chuyến');
    const delivery = resolveDelivery(car, {...data,startAt});
    const price = quote(car, startAt, endAt, false, delivery.fee);
    cleanupExpired();
    try {
        const id = transaction(() => {
            if (rebookOf) {
                const origin = one('SELECT * FROM bookings WHERE id=?', rebookOf);
                if (!origin || origin.renter_id !== u.id || origin.car_id !== car.id || origin.status !== 'CANCELLED')
                    fail(403, 'Đơn đã huỷ không hợp lệ để đặt lại');
            }
            if (overlaps(car.id, startAt, endAt))
                fail(409, 'Xe đã có lịch trong khoảng thời gian này (gồm khoảng đệm 2 giờ)');
            const instant = !!car.instant_book, status = instant ? 'PENDING_PAYMENT' : 'PENDING_OWNER';
            const ref = `DL${new Date().toISOString().slice(2, 10).replaceAll('-', '')}${randomBytes(3).toString('hex').toUpperCase()}`;
            return Number(run(`INSERT INTO bookings(reference,car_id,renter_id,start_at,end_at,status,owner_deadline,payment_deadline,rental_days,base_price,service_fee,insurance_fee,delivery_fee,deposit,total_amount,delivery_method,rebook_of,airport_id,airport_name,airport_terminal,airport_meeting_point,flight_number,arrival_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, ref, car.id, u.id, startAt, endAt, status, instant ? null : plusMinutes(settings().ownerApprovalMinutes), instant ? plusMinutes(settings().paymentMinutes) : null, price.rentalDays, price.basePrice, price.serviceFee, price.insuranceFee, price.deliveryFee, price.deposit, price.totalAmount, delivery.method, rebookOf, delivery.airport?.id || null, delivery.airport?.name || '', delivery.airport?.terminal || '', delivery.airport?.meeting_point || '', delivery.flightNumber, delivery.arrivalAt).lastInsertRowid);
        });
        return fullBooking(one('SELECT * FROM bookings WHERE id=?', id));
    }
    catch (e) {
        if (String(e.message).includes('OVERLAPPING'))
            fail(409, 'Xe vừa được người khác đặt');
        throw e;
    }
}
