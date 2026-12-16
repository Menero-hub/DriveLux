import { body, fail, send } from '../../http/response.mjs';
import { activateRole, publicUser, setSession, userFrom } from './service.mjs';
import { demoPayments, isProduction } from '../../config/runtime.mjs';
import { safeText } from '../../shared/validation.mjs';
import { one, run, transaction } from '../../database/connection.mjs';
import { hashPassword, verifyPassword } from '../../security/password.mjs';
import { createHash } from 'node:crypto';
import { completeRegistration, resendCodes, startRegistration, verificationEnabled } from '../verification/service.mjs';
export async function handleAuthRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/auth/me')
        return send(res, 200, {
            user: publicUser(userFrom(req)), demoPayments
        });
    if (method === 'POST' && pathname === '/api/auth/register') {
        const data = await body(req), fullName = safeText(data.fullName, 100), email = safeText(data.email, 200).toLowerCase(), password = String(data.password || ''), phone = typeof data.phone === 'string' ? data.phone.trim() : '';
        if (!phone || phone.length > 20 || !/^\+?[0-9][0-9 .()-]*$/.test(phone) || phone.replace(/\D/g, '').length < 7 || phone.replace(/\D/g, '').length > 15)
            fail(400, 'Vui lòng nhập số điện thoại hợp lệ (7–15 chữ số)');
        if (fullName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
            fail(400, 'Tên, email hoặc mật khẩu không hợp lệ (mật khẩu ít nhất 10 ký tự, gồm chữ và số)');
        if (one('SELECT id FROM users WHERE email=?', email))
            fail(409, 'Email này đã được sử dụng');
        // Public registration can never grant owner or administrator privileges.
        if (data.accountType === 'ADMIN' || data.role === 'ADMIN')
            fail(403, 'Không thể đăng ký tài khoản quản trị viên');
        if (data.accountType !== undefined && data.accountType !== 'RENTER')
            fail(400, 'Đăng ký chủ xe tại mục Dành cho chủ xe');
        // Step 1 of 2: send codes to the email and phone; the account is created in /register/verify.
        if (verificationEnabled())
            return send(res, 202, await startRegistration({ fullName, email, phone, passwordHash: hashPassword(password) }));
        const u = transaction(() => {
            const id = run('INSERT INTO users(full_name,email,phone,password_hash,role,is_owner) VALUES(?,?,?,?,?,?)', fullName, email, phone, hashPassword(password), 'USER', 0).lastInsertRowid;
            const user = one('SELECT * FROM users WHERE id=?', id);
            return user;
        });
        setSession(res, u);
        return send(res, 201, {
            user: publicUser(u)
        });
    }
    if (method === 'POST' && pathname === '/api/auth/register/verify') {
        const u = await completeRegistration(await body(req));
        setSession(res, u);
        return send(res, 201, { user: publicUser(u) });
    }
    if (method === 'POST' && pathname === '/api/auth/register/resend')
        return send(res, 202, await resendCodes((await body(req)).verificationId));
    if (method === 'POST' && pathname === '/api/auth/login') {
        const data = await body(req), email = safeText(data.email, 200).toLowerCase();
        const u = one('SELECT * FROM users WHERE email=?', email);
        if (!u || !verifyPassword(data.password || '', u.password_hash))
            fail(401, 'Email hoặc mật khẩu chưa chính xác');
        setSession(res, u);
        return send(res, 200, {
            user: publicUser(u)
        });
    }
    if (method === 'POST' && pathname === '/api/auth/switch-role') {
        const data=await body(req);
        return send(res,200,{user:publicUser(activateRole(req,data.role))});
    }
    if (method === 'POST' && pathname === '/api/auth/logout') {
        const m = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([0-9a-f]{64})/);
        if (m)
            run('DELETE FROM sessions WHERE token_hash=?', createHash('sha256').update(m[1]).digest('hex'));
        res.setHeader('Set-Cookie', `sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${isProduction ? '; Secure' : ''}`);
        return send(res, 200, {
            ok: true
        });
    }
    return false;
}
