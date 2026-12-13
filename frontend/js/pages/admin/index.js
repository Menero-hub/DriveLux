import { paymentStatusLabel } from '../payments/labels.js';
import { bankSettingsSection } from '../payments/index.js';
import { siteQrCard } from '../share/index.js';
import { esc, imageCar, money } from '../../shared/format.js';
import { badge, statusBadge } from '../../shared/status.js';
import { bookingCar } from '../../components/booking-card.js';
import { dateTime } from '../../shared/datetime.js';
import { link, site } from '../../components/navigation.js';
import { icon } from '../../shared/icons.js';
import { state } from '../../core/state.js';
import { emptyState } from '../../components/feedback.js';
import { profilePage } from '../account/profile.js';
import { portal, portalTabs, statCard } from '../../components/portal.js';
import { api } from '../../core/api.js';
import { openDialog } from '../../components/modal.js';
import { renderTemplate } from '../../core/templates.js';
import { adminThreadMarkup } from '../../components/support-chat.js';
export function adminCarTable(cars) { return renderTemplate("pages/admin/admin-car-table-section", {
    "content01": (cars.length), "content02": (cars.map(c => `<tr><td><div class="table-car"><img src="${imageCar(c)}" alt=""/><div><strong>${esc(c.brand)} ${esc(c.model)}</strong><span>${c.year} · ${esc(c.category)}</span></div></div></td><td>${esc(c.ownerName)}</td><td>${esc(c.city)}</td><td>${money(c.priceDay)}</td><td>${statusBadge(c.status)}</td><td><div class="table-actions">${c.status !== 'APPROVED' ? `<button class="btn btn-success btn-small" data-action="admin-car-approve" data-id="${c.id}">Duyệt</button>` : ''}<button class="btn btn-danger btn-small" data-action="admin-car-reject" data-id="${c.id}">Từ chối</button></div></td></tr>`).join(''))
}); }
export function adminBookingTable(bookings) { return renderTemplate("pages/admin/admin-booking-table-section", {
    "content01": (bookings.length), "content02": (bookings.map(b => `<tr><td><strong>${esc(b.reference)}</strong></td><td>${bookingCar(b)}</td><td>${esc(b.renter.fullName)}</td><td>${dateTime(b.start_at)}</td><td>${statusBadge(b.status)}<div class="booking-payment-note">${paymentStatusLabel(b.paymentSummary?.status)}</div></td><td>${money(b.total_amount)}</td><td>${link(`/bookings/${b.id}`, `Xem ${icon('arrow', 14)}`, 'btn btn-outline btn-small')}</td></tr>`).join(''))
}); }
export async function adminPage() {
    if (!state.user || state.user.role !== 'ADMIN')
        return site(`<section class="section"><div class="container">${emptyState('Không có quyền truy cập', 'Chỉ quản trị viên có thể mở trang này.', '', '/')}</div></section>`);
    const tab = new URLSearchParams(location.search).get('tab') || 'overview';
    if (tab === 'profile')
        return profilePage();
    let body = portalTabs('admin', tab);
    if (tab === 'overview') {
        const { metrics, trend, recentBookings } = await api('/api/admin/stats');
        body += renderTemplate("pages/admin/dashboard-section", {
            "content01": (statCard('card', 'Giao dịch đã ghi nhận', money(metrics.revenue))), "content02": (statCard('calendar', 'Tổng đơn thuê', metrics.bookings)), "content03": (statCard('car', 'Xe đang hiển thị', metrics.cars)), "content04": (statCard('users', 'Tài khoản', metrics.users)), "content05": (statCard('timer', 'Đơn chờ xử lý', metrics.pendingBookings)), "content06": (statCard('car', 'Xe chờ duyệt', metrics.pendingCars)), "content07": (statCard('check', 'Chuyến hoàn tất', metrics.completed)), "content08": (statCard('refresh', 'Chuyến đang thuê', metrics.active)), "content09": (trend.length ? `<div style="height:150px;display:flex;align-items:end;gap:18px;border-bottom:1px solid #e6e9e4;padding-bottom:10px">${trend.map(t => `<div style="flex:1;text-align:center"><div style="height:${Math.max(4, (t.value / Math.max(...trend.map(x => x.value))) * 118)}px;background:#bbab8b;border-radius:7px 7px 0 0" title="${money(t.value)}"></div><div class="small muted">${esc(t.month)}</div></div>`).join('')}</div>` : emptyState('Chưa có dữ liệu doanh thu', 'Dữ liệu sẽ cập nhật khi có giao dịch được ghi nhận.')), "content10": (adminBookingTable(recentBookings))
        });
    }
    else if (tab === 'cars') {
        const { cars } = await api('/api/admin/cars');
        body += adminCarTable(cars);
    }
    else if (tab === 'bookings') {
        const { bookings } = await api('/api/admin/bookings');
        body += adminBookingTable(bookings);
    }
    else if (tab === 'users') {
        const { users } = await api('/api/admin/users');
        body += renderTemplate("pages/admin/users-section", {
            "content01": (users.length), "content02": (users.map(u => `<tr><td><strong>${esc(u.full_name)}</strong></td><td>${esc(u.email)}</td><td>${u.role === 'ADMIN' ? 'Quản trị' : u.role === 'OWNER' ? 'Chủ xe' : 'Người thuê'}</td><td>${u.verified ? badge('Đã duyệt', 'green') : badge('Chưa duyệt', 'gold')}</td><td><button class="btn btn-outline btn-small" data-action="admin-user-verify" data-id="${u.id}" data-verified="${u.verified ? 0 : 1}">${u.verified ? 'Thu hồi duyệt' : 'Duyệt hồ sơ'}</button></td></tr>`).join(''))
        });
    }
    else if (tab === 'settings') {
        const { settings: configs } = await api('/api/admin/settings');
        body += renderTemplate("pages/admin/settings-section", {
            "content01": (configs.filter(s => s.key !== 'bookingBufferHours').map(s => `<div class="field-group"><label class="label">${esc(({
                serviceFeePercent: 'Phí dịch vụ (%)', insuranceFeePercent: 'Bảo hiểm (%)', commissionPercent: 'Hoa hồng chủ xe (%)', ownerApprovalMinutes: 'Thời gian duyệt (phút)', paymentMinutes: 'Thời hạn thanh toán (phút)', lateGraceMinutes: 'Ân hạn trả trễ (phút)'
            })[s.key] || s.key)}</label><input type="number" class="field" min="0" max="10000" name="${esc(s.key)}" value="${esc(s.value)}" /></div>`).join(''))
        });
        body += await bankSettingsSection();
        body += siteQrCard();
    }
    else if (tab === 'support') {
        const { conversations } = await api('/api/admin/support');
        const selected = Number(new URLSearchParams(location.search).get('user')) || conversations[0]?.id;
        const thread = selected ? await api(`/api/admin/support/${selected}`) : null;
        const list = conversations.length ? conversations.map(c => `<a data-link href="/admin?tab=support&user=${c.id}" class="support-conversation ${c.id === selected ? 'active' : ''}"><strong>${esc(c.full_name)}</strong>${c.unread && c.id !== selected ? `<span class="support-unread">${c.unread}</span>` : ''}<span class="small muted">${esc(c.email)}</span><span class="support-preview">${c.last_sender === 'USER' ? '' : '<span>Bạn/Trợ lý:</span> '}${esc(String(c.last_body || '').slice(0, 70))}</span></a>`).join('') : `<p class="muted small" style="padding:16px">Chưa có cuộc trò chuyện nào.</p>`;
        const conversation = thread ? `<div class="support-thread-head"><strong>${esc(thread.customer.full_name)}</strong><span class="small muted">${esc(thread.customer.email)} · ${esc(thread.customer.phone || '')}</span></div><div class="support-thread-messages" data-user="${thread.customer.id}" data-count="${thread.messages.length}">${adminThreadMarkup(thread.messages)}</div><form class="support-form" data-form="support-reply" data-user="${thread.customer.id}"><input class="field" name="text" maxlength="1000" placeholder="Nhập câu trả lời cho khách..." required /><button type="submit" class="btn btn-primary">${icon('send', 16)} Gửi</button></form>` : emptyState('Chưa có tin nhắn', 'Khi khách hàng nhắn tin qua khung chat, cuộc trò chuyện sẽ hiện ở đây.');
        body += `<div class="portal-card support-admin"><aside class="support-conversations">${list}</aside><section class="support-thread">${conversation}</section></div>`;
    }
    else if (tab === 'audit') {
        const { entries } = await api('/api/admin/audit');
        body += renderTemplate("pages/admin/audit-section", {
            "content01": (entries.map(e => `<tr><td>${esc(e.created_at)}</td><td>${esc(e.full_name || 'Hệ thống')}</td><td>${esc(e.action)}</td><td>${esc(e.object_id)}</td><td>${esc(e.detail)}</td></tr>`).join(''))
        });
    }
    portal('admin', tab, tab === 'overview' ? 'Tổng quan nền tảng' : tab === 'cars' ? 'Kiểm duyệt xe' : tab === 'users' ? 'Người dùng' : tab === 'settings' ? 'Cấu hình hệ thống' : tab === 'audit' ? 'Nhật ký kiểm toán' : tab === 'support' ? 'Hỗ trợ khách hàng' : 'Quản lý đặt xe', 'Theo dõi hoạt động của hệ thống DriveLux', body);
}
export function disputeDialog(id) {
    openDialog(renderTemplate("pages/admin/dispute-dialog", {
        "id": (id)
    }));
}
