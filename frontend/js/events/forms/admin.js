import { adminThreadMarkup } from '../../components/support-chat.js';
import { api, post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { renderRoute } from '../../core/router.js';
import { closeDialog } from '../../components/modal.js';
export async function submitSettings(form, data, type) {
    await post('/api/admin/settings', Object.fromEntries(Object.entries(data).map(([k, v]) => [
        k, Number(v)
    ])));
    toast('Đã lưu cấu hình');
    renderRoute();
}
export async function submitResolveDispute(form, data, type) {
    await post(`/api/admin/bookings/${data.id}/resolve`, {
        chargeAmount: Number(data.chargeAmount), reason: data.reason
    });
    closeDialog();
    toast('Đã ghi quyết định tranh chấp');
    renderRoute();
}

export async function submitSupportReply(form, data) {
    await post(`/api/admin/support/${form.dataset.user}`, { text: data.text });
    const list = document.querySelector('.support-thread-messages');
    const { messages } = await api(`/api/admin/support/${form.dataset.user}`);
    list.innerHTML = adminThreadMarkup(messages);
    list.dataset.count = messages.length;
    list.scrollTop = list.scrollHeight;
    form.reset();
    form.querySelector('input').focus();
}
