import { publicUser, required } from '../auth/service.mjs';
import { body, fail, send } from '../../http/response.mjs';
import { safeText } from '../../shared/validation.mjs';
import { one, run } from '../../database/connection.mjs';
import { hashPassword, verifyPassword } from '../../security/password.mjs';
import { isProduction } from '../../config/runtime.mjs';
export async function handleAccountsRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'POST' && pathname === '/api/me/profile') {
        const u = required(req), d = await body(req), name = safeText(d.fullName, 100), phone = safeText(d.phone, 20);
        if (name.length < 2 || phone.length > 20)
            fail(400, 'Thông tin hồ sơ không hợp lệ');
        run('UPDATE users SET full_name=?,phone=? WHERE id=?', name, phone, u.id);
        return send(res, 200, {
            user: publicUser({...one('SELECT * FROM users WHERE id=?', u.id), active_role: u.active_role})
        });
    }
    if (method === 'POST' && pathname === '/api/me/password') {
        const u = required(req), d = await body(req);
        if (!verifyPassword(d.currentPassword || '', u.password_hash))
            fail(403, 'Mật khẩu hiện tại chưa đúng');
        const next = String(d.newPassword || '');
        if (next.length < 10 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next))
            fail(400, 'Mật khẩu mới cần ít nhất 10 ký tự, gồm chữ và số');
        run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(next), u.id);
        run('DELETE FROM sessions WHERE user_id=?', u.id);
        res.setHeader('Set-Cookie', `sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${isProduction ? '; Secure' : ''}`);
        return send(res, 200, {
            ok: true
        });
    }
    return false;
}
