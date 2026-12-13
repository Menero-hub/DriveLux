import { send } from '../../http/response.mjs';
import { demoAdminRegistration, demoLogin, demoPayments } from '../../config/runtime.mjs';
import { settings } from '../settings/service.mjs';
export async function handleSystemRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/health')
        return send(res, 200, {
            ok: true, service: 'DriveLux', database: 'SQLite', demoPayments
        });
    if (method === 'GET' && pathname === '/api/meta')
        return send(res, 200, {
            cities: [
                'Hà Nội', 'Hồ Chí Minh', 'Đà Nẵng'
            ], categories: [
                'SUV', 'Sedan', '7 chỗ', 'Hạng sang', 'Xe điện'
            ], demoPayments, demoLogin, demoAdminRegistration, settings: {
                bookingBufferHours: settings().bookingBufferHours
            }
        });
    return false;
}
