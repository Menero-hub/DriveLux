import { esc } from './format.js';
export const statusLabels = {
    PENDING_OWNER: 'Chờ chủ xe duyệt', PENDING_PAYMENT: 'Chờ thanh toán', CONFIRMED: 'Đã xác nhận', ACTIVE: 'Đang thuê', RETURN_PENDING: 'Chờ xác nhận trả', COMPLETED: 'Hoàn tất', DISPUTED: 'Tranh chấp', CANCELLED: 'Đã huỷ', REJECTED: 'Đã từ chối', EXPIRED: 'Đã hết hạn', PENDING: 'Chờ duyệt', APPROVED: 'Đang hiển thị', HIDDEN: 'Đã ẩn'
};
export const statusColors = {
    PENDING_OWNER: 'gold', PENDING_PAYMENT: 'gold', CONFIRMED: 'green', ACTIVE: 'green', RETURN_PENDING: 'blue', COMPLETED: 'green', DISPUTED: 'red', CANCELLED: 'red', REJECTED: 'red', EXPIRED: 'red', PENDING: 'gold', APPROVED: 'green', HIDDEN: 'red'
};
export function badge(label, color = 'gold') { return `<span class="chip chip-${color}">${esc(label)}</span>`; }
export function statusBadge(code) { return badge(statusLabels[code] || code, statusColors[code] || 'blue'); }
