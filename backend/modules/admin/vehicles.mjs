import { body, fail, send } from '../../http/response.mjs';
import { all, run } from '../../database/connection.mjs';
import { carById, carData, carRowSql } from '../vehicles/service.mjs';
import { nowISO } from '../../shared/datetime.mjs';
import { safeText } from '../../shared/validation.mjs';
import { adminAudit } from '../audit/service.mjs';
export async function handleAdminVehicles(req, res, url, admin) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/admin/cars')
        return send(res, 200, {
            cars: all(`${carRowSql} ORDER BY c.id DESC`).map(c => carData(c, admin))
        });
    const approve = pathname.match(/^\/api\/admin\/cars\/(\d+)\/decision$/);
    if (method === 'POST' && approve) {
        const id = Number(approve[1]), car = carById(id), d = await body(req);
        if (!car)
            fail(404, 'Không tìm thấy xe');
        if (![
            'APPROVE', 'REJECT'
        ].includes(d.decision))
            fail(400, 'Quyết định không hợp lệ');
        if (car.insurance_expiry < nowISO().slice(0, 10) || car.inspection_expiry < nowISO().slice(0, 10))
            fail(409, 'Giấy tờ xe hết hạn');
        run('UPDATE cars SET status=?,admin_note=? WHERE id=?', d.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', safeText(d.reason, 200), id);
        adminAudit(admin, 'CAR_REVIEW', id, d.decision);
        return send(res, 200, {
            car: carData(carById(id), admin)
        });
    }
    return false;
}
