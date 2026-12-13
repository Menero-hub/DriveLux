import { requireRenter } from '../auth/service.mjs';
import { all, one, run } from '../../database/connection.mjs';
import { carById, carData, carRowSql } from '../vehicles/service.mjs';
import { fail, send } from '../../http/response.mjs';
export async function handleFavoritesRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/me/favorites') {
        const u = requireRenter(req);
        const rows = all(`${carRowSql} JOIN favorites f ON f.car_id=c.id WHERE f.user_id=? AND c.status='APPROVED'`, u.id);
        return send(res, 200, {
            cars: rows.map(c => carData(c, u))
        });
    }
    const favMatch = pathname.match(/^\/api\/favorites\/(\d+)$/);
    if (method === 'POST' && favMatch) {
        const u = requireRenter(req), carId = Number(favMatch[1]);
        if (!carById(carId))
            fail(404, 'Không tìm thấy xe');
        const current = one('SELECT 1 FROM favorites WHERE user_id=? AND car_id=?', u.id, carId);
        if (current)
            run('DELETE FROM favorites WHERE user_id=? AND car_id=?', u.id, carId);
        else
            run('INSERT INTO favorites(user_id,car_id) VALUES(?,?)', u.id, carId);
        return send(res, 200, {
            favorite: !current
        });
    }
    return false;
}
