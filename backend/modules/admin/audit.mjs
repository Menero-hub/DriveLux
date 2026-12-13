import { send } from '../../http/response.mjs';
import { all } from '../../database/connection.mjs';
export async function handleAdminAudit(req, res, url, admin) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/admin/audit')
        return send(res, 200, {
            entries: all('SELECT a.*,u.full_name FROM audit_log a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 100')
        });
    return false;
}
