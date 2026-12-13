import { body, fail, send } from '../../http/response.mjs';
import { all, one, run } from '../../database/connection.mjs';
import { requireAdmin, userFrom } from '../auth/service.mjs';
import { botAnswer, GUEST_HANDOFF, STAFF_HANDOFF } from './faq.mjs';
const publicMessage = m => ({ id: m.id, sender: m.sender, body: m.body, createdAt: m.created_at });
function cleanText(value) {
    const text = String(value || '').replace(/\s+/g, ' ').trim();
    if (!text) fail(400, 'Vui lòng nhập nội dung tin nhắn');
    if (text.length > 1000) fail(400, 'Tin nhắn tối đa 1000 ký tự');
    return text;
}
function insert(userId, sender, text, extra = {}) {
    const id = run('INSERT INTO support_messages(user_id,sender,body,staff_id,read_by_user,read_by_staff) VALUES(?,?,?,?,?,?)',
        userId, sender, text, extra.staffId ?? null, sender === 'USER' ? 1 : 0, sender === 'USER' ? 0 : 1).lastInsertRowid;
    return one('SELECT * FROM support_messages WHERE id=?', id);
}
export async function handleSupportRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/support/unread') {
        const user = userFrom(req);
        if (!user || user.role === 'ADMIN') return send(res, 200, { unread: 0 });
        return send(res, 200, { unread: one("SELECT COUNT(*) AS n FROM support_messages WHERE user_id=? AND sender='STAFF' AND read_by_user=0", user.id).n });
    }
    if (method === 'GET' && pathname === '/api/support/messages') {
        const user = userFrom(req);
        if (!user) return send(res, 200, { guest: true, messages: [] });
        const after = Number(url.searchParams.get('after') || 0);
        const messages = all('SELECT * FROM support_messages WHERE user_id=? AND id>? ORDER BY id LIMIT 200', user.id, after);
        run("UPDATE support_messages SET read_by_user=1 WHERE user_id=? AND sender!='USER'", user.id);
        return send(res, 200, { guest: false, messages: messages.map(publicMessage) });
    }
    if (method === 'POST' && pathname === '/api/support/messages') {
        const user = userFrom(req), text = cleanText((await body(req)).text);
        if (user?.role === 'ADMIN') fail(400, 'Quản trị viên trả lời khách trong mục Hỗ trợ khách hàng');
        const answer = botAnswer(text);
        if (!user) {
            // Guests get instant FAQ answers; nothing is stored.
            const now = new Date().toISOString();
            return send(res, 200, { guest: true, messages: [
                { id: 0, sender: 'USER', body: text, createdAt: now },
                { id: 0, sender: 'BOT', body: answer && !answer.handoff ? answer.text : GUEST_HANDOFF, createdAt: now }
            ] });
        }
        const created = [insert(user.id, 'USER', text)];
        if (answer && !answer.handoff) created.push(insert(user.id, 'BOT', answer.text));
        else {
            // Tell the customer once per 10 minutes that a person will reply, instead of after every message.
            const recent = one("SELECT id FROM support_messages WHERE user_id=? AND sender='BOT' AND body=? AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-10 minutes')", user.id, STAFF_HANDOFF);
            if (!recent || answer?.handoff) created.push(insert(user.id, 'BOT', STAFF_HANDOFF));
        }
        return send(res, 201, { guest: false, messages: created.map(publicMessage) });
    }
    if (method === 'GET' && pathname === '/api/admin/support') {
        requireAdmin(req);
        const conversations = all(`SELECT u.id, u.full_name, u.email, u.phone,
                (SELECT body FROM support_messages WHERE user_id=u.id ORDER BY id DESC LIMIT 1) AS last_body,
                (SELECT sender FROM support_messages WHERE user_id=u.id ORDER BY id DESC LIMIT 1) AS last_sender,
                MAX(m.created_at) AS last_at,
                SUM(CASE WHEN m.sender='USER' AND m.read_by_staff=0 THEN 1 ELSE 0 END) AS unread
            FROM support_messages m JOIN users u ON u.id=m.user_id GROUP BY u.id ORDER BY last_at DESC LIMIT 200`);
        return send(res, 200, { conversations });
    }
    const thread = pathname.match(/^\/api\/admin\/support\/(\d+)$/);
    if (thread && method === 'GET') {
        requireAdmin(req);
        const userId = Number(thread[1]), customer = one('SELECT id,full_name,email,phone FROM users WHERE id=?', userId);
        if (!customer) fail(404, 'Không tìm thấy khách hàng');
        const messages = all('SELECT * FROM support_messages WHERE user_id=? ORDER BY id LIMIT 500', userId);
        run("UPDATE support_messages SET read_by_staff=1 WHERE user_id=? AND sender='USER'", userId);
        return send(res, 200, { customer, messages: messages.map(publicMessage) });
    }
    if (thread && method === 'POST') {
        const admin = requireAdmin(req), userId = Number(thread[1]), text = cleanText((await body(req)).text);
        if (!one('SELECT id FROM users WHERE id=?', userId)) fail(404, 'Không tìm thấy khách hàng');
        return send(res, 201, { message: publicMessage(insert(userId, 'STAFF', text, { staffId: admin.id })) });
    }
    return false;
}
