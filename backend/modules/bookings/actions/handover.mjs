import { body, fail, send } from '../../../http/response.mjs';
import { integer, safeText } from '../../../shared/validation.mjs';
import { accountRole, isOwnerOf } from '../../auth/service.mjs';
import { one, run, transaction } from '../../../database/connection.mjs';
import { settings } from '../../settings/service.mjs';
import { nowISO } from '../../../shared/datetime.mjs';
import { paymentReference } from '../../payments/service.mjs';
import { PICKUP_GRACE_MS } from '../../payments/checkout.mjs';
import { adminAudit } from '../../audit/service.mjs';
import { fullBooking } from '../service.mjs';
export async function handleBookingHandover({ req, res, method, id, action, u, b, car }) {
    if (method === 'POST' && action === 'reconfirm-pickup') {
        if (!isOwnerOf(u, car))
            fail(403, 'Chỉ chủ xe sở hữu xe được tự xác nhận nhận xe lại');
        if (b.status === 'ACTIVE')
            fail(409, 'Chuyến đã ở trạng thái đang thuê');
        if (!['PENDING_OWNER', 'PENDING_PAYMENT', 'CONFIRMED', 'EXPIRED'].includes(b.status))
            fail(409, 'Trạng thái chuyến không thể xác nhận nhận xe lại');
        const isPastGrace = Date.now() > Date.parse(b.start_at) + PICKUP_GRACE_MS;
        if (!isPastGrace && b.status !== 'EXPIRED')
            fail(409, 'Chuyến vẫn trong 30 phút cho phép nhận xe bình thường, chưa cần xác nhận nhận xe lại');
        const data = await body(req);
        if (!data.licenseChecked)
            fail(400, 'Chủ xe phải xác nhận đã đối chiếu giấy phép lái xe bản gốc/VNeID');
        const mileage = integer(data.mileage, -1), fuel = integer(data.fuel, -1);
        const notes = safeText(data.notes, 900) || 'Chủ xe tự xác nhận nhận xe lại sau khi quá thời gian nhận xe';
        if (mileage < 0 || mileage > 10000000 || fuel < 0 || fuel > 100)
            fail(400, 'Số km hoặc mức nhiên liệu/pin không hợp lệ');
        if (!b.paid_at && data.paymentReceived !== true)
            fail(400, 'Cần xác nhận đã nhận đủ tiền thuê, phí và tiền cọc trước khi giao xe');
        const payMethod = ['CASH', 'BANK_TRANSFER'].includes(data.paymentMethod)
            ? data.paymentMethod
            : (['CASH', 'BANK_TRANSFER'].includes(b.payment_method) ? b.payment_method : 'CASH');
        try {
            transaction(() => {
                const stamp = nowISO();
                const durationMs = Math.max(4 * 3600000, Date.parse(b.end_at) - Date.parse(b.start_at));
                const endPassed = Date.parse(b.end_at) <= Date.now();
                const nextStartAt = endPassed ? stamp : b.start_at;
                const nextEndAt = endPassed ? new Date(Date.now() + durationMs).toISOString() : b.end_at;
                const conflictBooking = one(
                    `SELECT id FROM bookings WHERE car_id=? AND id<>? AND status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','DISPUTED') AND unixepoch(?) < unixepoch(end_at)+7200 AND unixepoch(?)+7200 > unixepoch(start_at) LIMIT 1`,
                    b.car_id, id, nextStartAt, nextEndAt
                );
                if (conflictBooking)
                    fail(409, 'Xe đã có lịch đặt khác trùng thời gian, không thể xác nhận nhận xe lại');
                const conflictMaint = one(
                    `SELECT id FROM maintenance WHERE car_id=? AND unixepoch(?) < unixepoch(end_at)+7200 AND unixepoch(?)+7200 > unixepoch(start_at) LIMIT 1`,
                    b.car_id, nextStartAt, nextEndAt
                );
                if (conflictMaint)
                    fail(409, 'Xe đang có lịch bảo dưỡng trùng thời gian này');
                if (!b.paid_at) {
                    run(`INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'CHARGE',?,'COMPLETED',?)
                        ON CONFLICT(external_ref) DO UPDATE SET status='COMPLETED',provider=excluded.provider,amount=excluded.amount`,
                        id, `MANUAL-CHARGE-${id}`, b.total_amount, `MANUAL_${payMethod}`);
                    run(`UPDATE bookings SET payment_timing=COALESCE(payment_timing,'AT_PICKUP'),payment_method=?,payment_status='PAID',paid_at=?,payment_confirmed_by=?,payment_selected_at=COALESCE(payment_selected_at,?) WHERE id=?`,
                        payMethod, stamp, u.id, stamp, id);
                }
                const existingPickup = one("SELECT * FROM inspections WHERE booking_id=? AND type='PICKUP'", id);
                if (!existingPickup) {
                    run("INSERT INTO inspections(booking_id,type,mileage,fuel,notes,license_checked,owner_confirmed,renter_confirmed) VALUES(?,'PICKUP',?,?,?,1,1,1)", id, mileage, fuel, notes);
                } else {
                    run('UPDATE inspections SET mileage=?,fuel=?,notes=?,license_checked=1,owner_confirmed=1,renter_confirmed=1 WHERE id=?', mileage, fuel, notes, existingPickup.id);
                }
                run("UPDATE bookings SET start_at=?,end_at=?,status='ACTIVE',owner_deadline=NULL,payment_deadline=NULL WHERE id=?", nextStartAt, nextEndAt, id);
                adminAudit(u, 'OWNER_RECONFIRM_PICKUP', id, `${payMethod}:${b.total_amount} VND`);
            });
        } catch (e) {
            if (String(e.message).includes('OVERLAPPING'))
                fail(409, 'Xe đã có lịch đặt khác trùng thời gian, không thể xác nhận nhận xe lại');
            throw e;
        }
        return send(res, 200, {
            booking: fullBooking(one('SELECT * FROM bookings WHERE id=?', id))
        });
    }
    if (method === 'POST' && action === 'inspection') {
        if (![
            'CONFIRMED', 'ACTIVE', 'RETURN_PENDING'
        ].includes(b.status))
            fail(409, 'Trạng thái chuyến không cho phép lập biên bản');
        const data = await body(req), type = data.type;
        if (![
            'PICKUP', 'RETURN'
        ].includes(type))
            fail(400, 'Loại biên bản không hợp lệ');
        if (type === 'PICKUP' && b.status !== 'CONFIRMED')
            fail(409, 'Xe chưa thể bàn giao');
        if (type === 'RETURN' && ![
            'ACTIVE', 'RETURN_PENDING'
        ].includes(b.status))
            fail(409, 'Xe chưa đến bước trả');
        if (type === 'PICKUP' && Date.now() < Date.parse(b.start_at) - 2 * 3600000)
            fail(409, 'Chưa đến khung giờ bàn giao (2 giờ trước giờ nhận)');
        if (type === 'PICKUP' && !b.paid_at) fail(409, 'Cần xác nhận đã nhận đủ tiền trước khi bàn giao xe');
        const mileage = integer(data.mileage, -1), fuel = integer(data.fuel, -1), notes = safeText(data.notes, 900);
        if (mileage < 0 || mileage > 10000000 || fuel < 0 || fuel > 100)
            fail(400, 'Số km hoặc mức nhiên liệu/pin không hợp lệ');
        if (accountRole(u) === 'ADMIN' && !isOwnerOf(u, car))
            fail(403, 'Quản trị viên không tham gia ký biên bản giao nhận');
        const isOwner = isOwnerOf(u, car);
        if (type === 'PICKUP' && !isOwner && Date.now() > Date.parse(b.start_at) + PICKUP_GRACE_MS)
            fail(409, 'Đã quá thời gian nhận xe hơn 30 phút, vui lòng gọi hỗ trợ (liên hệ chủ xe) để chủ xe xác nhận nhận xe lại');
        const ownerSelfConfirm = isOwner && data.ownerSelfConfirm === true && (
            (type === 'PICKUP' && Date.now() > Date.parse(b.start_at) + PICKUP_GRACE_MS) ||
            type === 'RETURN'
        );
        const original = one('SELECT * FROM inspections WHERE booking_id=? AND type=?', id, type);
        if (type === 'PICKUP' && isOwner && !data.licenseChecked)
            fail(400, 'Chủ xe phải xác nhận đã đối chiếu giấy phép lái xe bản gốc/VNeID');
        if (type === 'RETURN') {
            const pickup = one("SELECT * FROM inspections WHERE booking_id=? AND type='PICKUP'", id);
            if (!pickup)
                fail(409, 'Chưa có biên bản nhận xe');
            if (mileage < pickup.mileage)
                fail(400, 'Số km lúc trả không thể nhỏ hơn lúc nhận');
        }
        transaction(() => {
            if (!original) {
                run('INSERT INTO inspections(booking_id,type,mileage,fuel,notes,license_checked,owner_confirmed,renter_confirmed) VALUES(?,?,?,?,?,?,?,?)', id, type, mileage, fuel, notes, isOwner && data.licenseChecked ? 1 : 0, isOwner ? 1 : 0, (isOwner && !ownerSelfConfirm) ? 0 : 1);
            }
            else {
                if (!ownerSelfConfirm && (original.owner_confirmed && isOwner || original.renter_confirmed && !isOwner))
                    fail(409, 'Phía này đã xác nhận biên bản');
                if (isOwner)
                    run('UPDATE inspections SET owner_confirmed=1,renter_confirmed=CASE WHEN ? THEN 1 ELSE renter_confirmed END,license_checked=?,mileage=?,fuel=?,notes=? WHERE id=?', ownerSelfConfirm ? 1 : 0, type === 'PICKUP' ? 1 : original.license_checked, mileage, fuel, notes, original.id);
                else
                    run('UPDATE inspections SET renter_confirmed=1 WHERE id=?', original.id);
            }
            const checked = one('SELECT * FROM inspections WHERE booking_id=? AND type=?', id, type);
            if (type === 'PICKUP' && checked.owner_confirmed && checked.renter_confirmed && checked.license_checked)
                run("UPDATE bookings SET status='ACTIVE' WHERE id=?", id);
            if (type === 'RETURN') {
                if (b.status === 'ACTIVE')
                    run("UPDATE bookings SET status='RETURN_PENDING' WHERE id=?", id);
                if (checked.owner_confirmed && checked.renter_confirmed) {
                    const pickup = one("SELECT * FROM inspections WHERE booking_id=? AND type='PICKUP'", id);
                    const kms = Math.max(0, checked.mileage - pickup.mileage - b.rental_days * car.km_limit);
                    const excessKm = kms * car.excess_km_fee;
                    const grace = settings().lateGraceMinutes;
                    const lateMinutes = Math.max(0, (Date.now() - Date.parse(b.end_at)) / 60000 - grace);
                    const lateHours = Math.ceil(lateMinutes / 60);
                    const lateFee = lateHours <= 10 ? Math.round(lateHours * car.price_day * 0.1) : Math.round(car.price_day);
                    const surcharge = excessKm + lateFee;
                    run('UPDATE inspections SET extra_fee=? WHERE id=?', surcharge, checked.id);
                    if (surcharge > 0) {
                        run("UPDATE bookings SET status='DISPUTED' WHERE id=?", id);
                    }
                    else {
                        run("UPDATE bookings SET status='COMPLETED',completed_at=? WHERE id=?", nowISO(), id);
                        run("INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'DEPOSIT_REFUND',?,'PENDING','DEMO')", id, paymentReference('DEPOSIT'), Math.max(0, b.deposit - surcharge));
                        run("INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'PAYOUT',?,'PENDING','DEMO')", id, paymentReference('PAYOUT'), Math.round(b.base_price * (1 - settings().commissionPercent / 100)));
                    }
                }
            }
        });
        return send(res, 200, {
            booking: fullBooking(one('SELECT * FROM bookings WHERE id=?', id))
        });
    }
    return false;
}
