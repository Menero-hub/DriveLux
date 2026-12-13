import { createHash, randomBytes } from 'node:crypto';
import { one, run } from '../../database/connection.mjs';
import { fail } from '../../http/response.mjs';
import { DAY, isProduction } from '../../config/runtime.mjs';
export const accountRole = u => u.role === 'ADMIN' ? 'ADMIN' : u.role === 'USER' ? (u.is_owner ? (u.active_role === 'RENTER' ? 'RENTER' : 'OWNER') : 'RENTER') : 'STAFF';
export const publicUser = u => u ? ({
    id: u.id, fullName: u.full_name, email: u.email, phone: u.phone, role: accountRole(u), isOwner: accountRole(u) === 'OWNER', ownerRegistered: u.role === 'USER' && !!u.is_owner, availableRoles: u.role === 'USER' && u.is_owner ? ['RENTER','OWNER'] : [accountRole(u)], verified: !!u.verified, verificationNote: u.verification_note || ''
}) : null;
export function userFrom(req) {
    const match = (req.headers.cookie || '').match(/(?:^|;\s*)sid=([0-9a-f]{64})(?:;|$)/);
    if (!match)
        return null;
    const hash = createHash('sha256').update(match[1]).digest('hex');
    return one('SELECT u.*,s.active_role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?', hash, Date.now());
}
export function required(req) {
    const u = userFrom(req);
    if (!u)
        fail(401, 'Vui lòng đăng nhập để tiếp tục');
    return u;
}
export function requireAdmin(req) {
    const u = required(req);
    if (accountRole(u) !== 'ADMIN')
        fail(403, 'Chỉ quản trị viên được phép thao tác');
    return u;
}
export function requireOwner(req) {
    const u = required(req);
    if (accountRole(u) !== 'OWNER')
        fail(403, 'Chỉ tài khoản chủ xe được phép thao tác');
    return u;
}
export function requireRenter(req) {
    const u = required(req);
    if (accountRole(u) !== 'RENTER')
        fail(403, 'Chỉ tài khoản người thuê được phép thao tác');
    return u;
}
export function isOwnerOf(user, car) { return !!user && ['OWNER', 'ADMIN'].includes(accountRole(user)) && user.id === car.owner_id; }
export function setSession(res, u) {
    const token = randomBytes(32).toString('hex');
    const hash = createHash('sha256').update(token).digest('hex');
    run('INSERT INTO sessions(token_hash,user_id,expires_at,created_at,active_role) VALUES(?,?,?,?,?)', hash, u.id, Date.now() + 7 * DAY, Date.now(), accountRole(u));
    res.setHeader('Set-Cookie', `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${isProduction ? '; Secure' : ''}`);
}

export function activateRole(req, role) {
    const user=required(req);
    if(user.role!=='USER'||!user.is_owner||!['RENTER','OWNER'].includes(role)) fail(403,'Tài khoản chưa đăng ký vai trò này');
    const match=(req.headers.cookie||'').match(/(?:^|;\s*)sid=([0-9a-f]{64})(?:;|$)/);
    run('UPDATE sessions SET active_role=? WHERE token_hash=?',role,createHash('sha256').update(match[1]).digest('hex'));
    return {...user,active_role:role};
}
