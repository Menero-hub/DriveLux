import { body, fail, send } from '../../http/response.mjs';
import { all, run } from '../../database/connection.mjs';
import { adminAudit } from '../audit/service.mjs';
import { settings } from '../settings/service.mjs';
export async function handleAdminSettings(req, res, url, admin) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/admin/settings')
        return send(res, 200, {
            settings: all('SELECT key,value FROM settings')
        });
    if (method === 'POST' && pathname === '/api/admin/settings') {
        const d = await body(req), allow = [
            'serviceFeePercent', 'insuranceFeePercent', 'commissionPercent', 'ownerApprovalMinutes', 'paymentMinutes', 'lateGraceMinutes'
        ];
        for (const [key, val] of Object.entries(d)) {
            if (!allow.includes(key))
                fail(400, `Không được cập nhật ${key}`);
            const n = Number(val);
            if (!Number.isInteger(n) || n < 0 || n > 10000)
                fail(400, 'Giá trị không hợp lệ');
            run("UPDATE settings SET value=?,updated_at=datetime('now') WHERE key=?", String(n), key);
            adminAudit(admin, 'SETTING_UPDATED', key, String(n));
        }
        return send(res, 200, {
            settings: settings()
        });
    }
    return false;
}
