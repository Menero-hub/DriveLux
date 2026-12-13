import { body } from '../../../http/response.mjs';
import { bankConfiguration } from '../../payments/configuration.mjs';
import { choosePayment, reportTransfer, confirmReceipt, rejectTransfer, paymentMethods, paymentTimings } from '../../payments/checkout.mjs';
import { bookingConversion } from '../../currency/service.mjs';
import { demoPayments } from '../../../config/runtime.mjs';
import { fail, send } from '../../../http/response.mjs';
import { accountRole } from '../../auth/service.mjs';
import { fullBooking } from '../service.mjs';
import { one, run, transaction } from '../../../database/connection.mjs';
import { nowISO } from '../../../shared/datetime.mjs';
export async function handleBookingPayment({ req, res, method, id, action, u, b, car }) {
    if (method === 'GET' && action === 'payment-options') {
        return send(res, 200, {booking: fullBooking(b), bank: bankConfiguration(), timings: paymentTimings, methods: paymentMethods});
    }
    if (method === 'GET' && action === 'conversion') {
        const currency = new URL(req.url, 'http://localhost').searchParams.get('currency') || 'VND';
        return send(res, 200, await bookingConversion(b, currency));
    }
    if (method === 'POST' && ['payment-choice', 'report-transfer', 'confirm-receipt', 'reject-transfer'].includes(action)) {
        const data = await body(req);
        let result;
        if (action === 'payment-choice') result = choosePayment(u, id, data);
        if (action === 'report-transfer') result = reportTransfer(u, id, data);
        if (action === 'confirm-receipt') result = confirmReceipt(u, id, car, data);
        if (action === 'reject-transfer') result = rejectTransfer(u, id, car, data);
        return send(res, 200, {booking: fullBooking(one('SELECT * FROM bookings WHERE id=?', id)), ...result});
    }
    if (method === 'POST' && action === 'pay-demo') {
        if (!demoPayments)
            fail(403, 'Tính năng ghi nhận thanh toán đang tắt');
        if (accountRole(u) !== 'RENTER' || u.id !== b.renter_id)
            fail(403, 'Chỉ người thuê được xác nhận thanh toán');
        if (b.payment_selected_at) fail(409, 'Đơn đã chọn phương thức thanh toán, cần xác nhận nhận tiền');
        if (b.status === 'CONFIRMED')
            return send(res, 200, {
                booking: fullBooking(b), alreadyProcessed: true
            });
        if (b.status !== 'PENDING_PAYMENT')
            fail(409, 'Chuyến không ở trạng thái chờ thanh toán');
        transaction(() => {
            run("INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,?,'CHARGE',?,'COMPLETED','DEMO')", id, `DEMO-CHARGE-${id}`, b.total_amount);
            run("UPDATE bookings SET status='CONFIRMED',payment_status='PAID',paid_at=? WHERE id=?", nowISO(), id);
        });
        return send(res, 200, {
            booking: fullBooking(one('SELECT * FROM bookings WHERE id=?', id)), demo: true
        });
    }
    return false;
}
