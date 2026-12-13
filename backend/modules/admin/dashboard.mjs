import { all, one } from '../../database/connection.mjs';
import { send } from '../../http/response.mjs';
import { fullBooking } from '../bookings/service.mjs';
export async function handleAdminDashboard(req, res, url, admin) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/admin/stats') {
        const bookings = all('SELECT status,base_price,paid_at FROM bookings');
        const revenue = one("SELECT COALESCE(SUM(MAX(p.amount-b.deposit,0)),0) AS value FROM payments p JOIN bookings b ON b.id=p.booking_id WHERE p.type='CHARGE' AND p.status='COMPLETED'").value;
        const refunds = one("SELECT COALESCE(SUM(MAX(p.amount-b.deposit,0)),0) AS value FROM payments p JOIN bookings b ON b.id=p.booking_id WHERE p.type='REFUND' AND p.status='COMPLETED'").value;
        const metrics = {
            cars: one("SELECT COUNT(*) AS n FROM cars WHERE status='APPROVED'").n, pendingCars: one("SELECT COUNT(*) AS n FROM cars WHERE status='PENDING'").n, users: one('SELECT COUNT(*) AS n FROM users').n, bookings: bookings.length, active: bookings.filter(b => b.status === 'ACTIVE').length, pendingBookings: bookings.filter(b => [
                'PENDING_OWNER', 'PENDING_PAYMENT'
            ].includes(b.status)).length, revenue: revenue - refunds, completed: bookings.filter(b => b.status === 'COMPLETED').length
        };
        const trend = all("SELECT strftime('%Y-%m',paid_at) AS month,COUNT(*) AS count,SUM(total_amount-deposit) AS value FROM bookings WHERE paid_at IS NOT NULL GROUP BY strftime('%Y-%m',paid_at) ORDER BY month DESC LIMIT 6").reverse();
        return send(res, 200, {
            metrics, trend, recentBookings: all('SELECT * FROM bookings ORDER BY id DESC LIMIT 8').map(fullBooking)
        });
    }
    if (method === 'GET' && pathname === '/api/admin/bookings')
        return send(res, 200, {
            bookings: all('SELECT * FROM bookings ORDER BY id DESC LIMIT 100').map(fullBooking)
        });
    return false;
}
