import { api, post } from '../core/api.js';
import { state } from '../core/state.js';
import { esc } from '../shared/format.js';
import { icon } from '../shared/icons.js';
// Floating customer-care chat. FAQ questions are answered at once by the assistant; logged-in customers
// can also talk to staff, who reply from Admin → Hỗ trợ khách hàng.
const QUICK = ['Cách thuê xe', 'Giấy tờ cần chuẩn bị', 'Thanh toán & VietQR', 'Hủy chuyến & hoàn tiền', 'Giao xe tại sân bay', 'Gặp nhân viên tư vấn'];
const chat = { open: false, messages: [], lastId: 0, userId: null, loaded: false, timer: null, badgeTimer: null, adminTimer: null };
let box;
const time = iso => new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const senderLabel = { BOT: 'Trợ lý tự động', STAFF: 'Nhân viên DriveLux' };
function bubble(m) {
    const mine = m.sender === 'USER';
    return `<div class="support-msg ${mine ? 'mine' : m.sender === 'STAFF' ? 'staff' : 'bot'}">${mine ? '' : `<span class="support-who">${senderLabel[m.sender]}</span>`}<p>${esc(m.body)}</p><time>${time(m.createdAt)}</time></div>`;
}
function welcome() {
    const name = state.user?.fullName ? state.user.fullName.trim().split(/\s+/).slice(-1)[0] : '';
    return { sender: 'BOT', body: `Xin chào${name ? ' ' + name : ''}! Mình là trợ lý DriveLux. Bạn cần hỗ trợ gì về thuê xe, thanh toán hay giấy tờ?`, createdAt: new Date().toISOString() };
}
function renderMessages() {
    const list = box?.querySelector('.support-messages');
    if (!list) return;
    list.innerHTML = [welcome(), ...chat.messages].map(bubble).join('');
    list.scrollTop = list.scrollHeight;
}
function setBadge(count) {
    const badge = box?.querySelector('.support-badge');
    if (!badge) return;
    badge.hidden = !count;
    badge.textContent = count > 9 ? '9+' : String(count);
}
async function fetchNew() {
    if (!state.user) return;
    const { messages } = await api(`/api/support/messages?after=${chat.lastId}`);
    if (!messages.length) return;
    chat.messages.push(...messages);
    chat.lastId = messages[messages.length - 1].id;
    renderMessages();
}
function schedule() {
    clearInterval(chat.timer);
    clearInterval(chat.badgeTimer);
    if (!state.user || state.user.role === 'ADMIN') return;
    if (chat.open) chat.timer = setInterval(() => fetchNew().catch(() => {}), 5000);
    else {
        const check = () => api('/api/support/unread').then(r => setBadge(r.unread)).catch(() => {});
        check();
        chat.badgeTimer = setInterval(check, 30000);
    }
}
export function mountSupportChat() {
    box = document.createElement('div');
    box.className = 'support-chat';
    box.id = 'support-chat';
    box.innerHTML = `<button type="button" class="support-launcher" data-action="support-toggle" aria-expanded="false" aria-controls="support-panel" aria-label="Mở hỗ trợ trực tuyến">${icon('chat', 26)}<span class="support-badge" hidden>0</span></button>
<section class="support-panel" id="support-panel" role="dialog" aria-label="Hỗ trợ khách hàng" hidden>
<header class="support-head"><span class="support-avatar">${icon('chat', 20)}</span><div><strong>Hỗ trợ DriveLux</strong><span><i class="support-dot"></i>Trực tuyến · thường phản hồi trong vài phút</span></div><button type="button" class="support-close" data-action="support-toggle" aria-label="Đóng hỗ trợ">${icon('close', 18)}</button></header>
<div class="support-messages" aria-live="polite"></div>
<div class="support-quick">${QUICK.map(q => `<button type="button" data-action="support-quick" data-text="${esc(q)}">${esc(q)}</button>`).join('')}</div>
<form class="support-form" data-form="support-chat" autocomplete="off"><input class="field" name="text" maxlength="1000" placeholder="Nhập câu hỏi của bạn..." aria-label="Nội dung tin nhắn" required /><button type="submit" class="btn btn-primary" aria-label="Gửi tin nhắn">${icon('send', 18)}</button></form>
<p class="support-note"></p>
</section>`;
    document.body.append(box);
    syncSupportChat();
}
// Called on every route change: hides the widget for admins, resets history when the account changes.
export function syncSupportChat() {
    if (!box) return;
    const userId = state.user?.id ?? null;
    box.hidden = state.user?.role === 'ADMIN';
    if (userId !== chat.userId) {
        chat.userId = userId;
        chat.messages = [];
        chat.lastId = 0;
        chat.loaded = false;
        setBadge(0);
        if (chat.open) loadHistory();
        else renderMessages();
    }
    const note = box.querySelector('.support-note');
    note.innerHTML = state.user ? '' : '<button type="button" class="text-button" data-action="login">Đăng nhập</button> để trò chuyện trực tiếp với nhân viên.';
    schedule();
    watchAdminThread();
}
async function loadHistory() {
    if (state.user && !chat.loaded) {
        const { messages } = await api('/api/support/messages');
        chat.messages = messages;
        chat.lastId = messages.length ? messages[messages.length - 1].id : 0;
        chat.loaded = true;
    }
    renderMessages();
}
async function send(text) {
    const result = await post('/api/support/messages', { text });
    chat.messages.push(...result.messages);
    const stored = result.messages.filter(m => m.id);
    if (stored.length) chat.lastId = Math.max(chat.lastId, ...stored.map(m => m.id));
    renderMessages();
}
export const supportActions = {
    'support-toggle': async () => {
        chat.open = !chat.open;
        box.classList.toggle('open', chat.open);
        box.querySelector('.support-panel').hidden = !chat.open;
        box.querySelector('.support-launcher').setAttribute('aria-expanded', String(chat.open));
        if (chat.open) {
            setBadge(0);
            await loadHistory();
            box.querySelector('.support-form input').focus();
        }
        schedule();
    },
    'support-quick': el => send(el.dataset.text)
};
export async function submitSupportChat(form, data) {
    const text = String(data.text || '').trim();
    if (!text) return;
    form.reset();
    await send(text);
    form.querySelector('input').focus();
}
// Admin: keep the open conversation fresh without wiping a reply that is being typed.
function watchAdminThread() {
    clearInterval(chat.adminTimer);
    if (state.user?.role !== 'ADMIN') return;
    chat.adminTimer = setInterval(async () => {
        const list = document.querySelector('.support-thread-messages');
        if (!list) return;
        try {
            const { messages } = await api(`/api/admin/support/${list.dataset.user}`);
            if (messages.length !== Number(list.dataset.count)) {
                list.innerHTML = adminThreadMarkup(messages);
                list.dataset.count = messages.length;
                list.scrollTop = list.scrollHeight;
            }
        } catch {}
    }, 6000);
}
export function adminThreadMarkup(messages) {
    return messages.map(m => `<div class="support-msg ${m.sender === 'USER' ? 'customer' : m.sender === 'STAFF' ? 'mine staff' : 'bot'}"><span class="support-who">${m.sender === 'USER' ? 'Khách hàng' : senderLabel[m.sender]}</span><p>${esc(m.body)}</p><time>${new Date(m.createdAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}</time></div>`).join('');
}
