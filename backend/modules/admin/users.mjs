import { body, fail, send } from '../../http/response.mjs';
import { all, one, run } from '../../database/connection.mjs';
import { accountRole } from '../auth/service.mjs';
import { safeText } from '../../shared/validation.mjs';
import { adminAudit } from '../audit/service.mjs';
export async function handleAdminUsers(req, res, url, admin) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/admin/users')
        return send(res, 200, {
            users: all('SELECT id,full_name,email,phone,role,is_owner,verified,created_at FROM users ORDER BY id DESC').map(u => ({
                ...u, role: accountRole(u)
            }))
        });
    const verify = pathname.match(/^\/api\/admin\/users\/(\d+)\/verification$/);
    if (method === 'POST' && verify) {
        const id = Number(verify[1]), d = await body(req);
        if (!one('SELECT id FROM users WHERE id=?', id))
            fail(404, 'Không tìm thấy người dùng');
        run('UPDATE users SET verified=?,verification_note=? WHERE id=?', d.verified ? 1 : 0, safeText(d.note, 300), id);
        adminAudit(admin, 'USER_VERIFICATION', id, String(!!d.verified));
        return send(res, 200, {
            ok: true
        });
    }
    return false;
}
