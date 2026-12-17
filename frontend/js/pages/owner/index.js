import { ownerEnrollmentPage } from './enrollment.js';
import { esc, imageCar, money } from '../../shared/format.js';
import { statusBadge } from '../../shared/status.js';
import { link } from '../../components/navigation.js';
import { icon } from '../../shared/icons.js';
import { renderTemplate } from '../../core/templates.js';
import { state } from '../../core/state.js';
import { defaultEnd, defaultStart, nextDate } from '../../shared/datetime.js';
import { emptyState, noAccess, notLogged } from '../../components/feedback.js';
import { profilePage } from '../account/profile.js';
import { portal, portalTabs, statCard } from '../../components/portal.js';
import { api } from '../../core/api.js';
import { bookingCard } from '../../components/booking-card.js';
import { openDialog } from '../../components/modal.js';
export function ownerCarTable(cars) { return renderTemplate("pages/owner/owner-car-table-section", {
    "content01": (cars.length), "content02": (cars.map(c => `<tr><td><div class="table-car"><img src="${imageCar(c)}" alt=""/><div><strong>${esc(c.brand)} ${esc(c.model)}</strong><span>${esc(c.category)} · ${c.year}</span></div></div></td><td>${esc(c.city)}</td><td><strong>${money(c.priceDay)}</strong></td><td>${statusBadge(c.status)}</td><td><div class="table-actions">${link(`/cars/${c.id}`, ` ${icon('eye', 14)} Xem`, 'btn btn-outline btn-small')}<button class="btn btn-outline btn-small" data-action="owner-car-photos" data-id="${c.id}">Đổi ảnh</button><button class="btn btn-outline btn-small" data-action="edit-pricing" data-id="${c.id}">Sửa giá</button><button class="btn btn-outline btn-small" data-action="airport-settings" data-id="${c.id}">Giao sân bay</button>${c.status === 'APPROVED' ? `<button class="btn btn-outline btn-small" data-action="hide-car" data-id="${c.id}">Ẩn xe</button>` : ''}${c.status === 'APPROVED' ? `<button class="btn btn-outline btn-small" data-action="maintenance" data-id="${c.id}">Bảo dưỡng</button>` : ''}</div></td></tr>`).join(''))
}); }
export function ownerCarForm() {
    return renderTemplate("pages/owner/owner-car-form", {
        "content01": (state.meta.categories.map(c => `<option>${esc(c)}</option>`).join('')), "content02": (state.meta.cities.map(c => `<option>${esc(c)}</option>`).join('')), "nextDateContent": (nextDate(0)), "nextDateContent4": (nextDate(0)), "iconPlus": (icon('plus', 17))
    });
}
export async function ownerPage() {
    if (state.user?.role !== 'OWNER') return ownerEnrollmentPage();
    const tab = new URLSearchParams(location.search).get('tab') || 'overview';
    if (tab === 'profile')
        return profilePage();
    let body = portalTabs('owner', tab), cars = [], bookings = [];
    if (tab !== 'new') {
        [
            {
                cars
            }, {
                bookings
            }
        ] = await Promise.all([
            api('/api/owner/cars'), api('/api/owner/bookings')
        ]);
    }
    if (tab === 'overview') {
        body += `<div class="stats-grid">${statCard('car', 'Tổng số xe', cars.length)}${statCard('circleCheck', 'Xe đang hiển thị', cars.filter(c => c.status === 'APPROVED').length)}${statCard('calendar', 'Yêu cầu chờ duyệt', bookings.filter(b => b.status === 'PENDING_OWNER').length)}${statCard('chart', 'Tổng chuyến thuê', bookings.length)}</div>`;
        body += `<div class="portal-card"><div class="section-header"><h3>Yêu cầu thuê gần đây</h3>${link('/owner?tab=bookings', 'Xem tất cả', 'text-link')}</div>${bookings.length ? `<div class="book-list">${bookings.slice(0, 3).map(bookingCard).join('')}</div>` : emptyState('Chưa có yêu cầu thuê', 'Khi khách gửi yêu cầu, thông tin sẽ được hiển thị tại đây.')}</div>`;
    }
    else if (tab === 'cars') {
        body += ownerCarTable(cars);
    }
    else if (tab === 'new') {
        body += state.user.verified ? ownerCarForm() : emptyState('Hồ sơ đang chờ xác minh', 'Chủ xe có thể đăng xe sau khi quản trị viên duyệt hồ sơ.');
    }
    else if (tab === 'bookings') {
        body += bookings.length ? `<div class="book-list">${bookings.map(bookingCard).join('')}</div>` : emptyState('Chưa có yêu cầu thuê', 'Yêu cầu của khách thuê sẽ xuất hiện ở đây khi có đặt xe mới.');
    }
    portal('owner', tab, tab === 'new' ? 'Đăng xe mới' : tab === 'cars' ? 'Quản lý xe' : tab === 'bookings' ? 'Yêu cầu thuê xe' : 'Trung tâm chủ xe', 'Tất cả xe và lịch thuê trên một giao diện', body, link('/owner?tab=new', ` ${icon('plus', 16)} Thêm xe mới`, 'btn btn-dark'));
}
export async function pricingDialog(id) {
    const { car } = await api(`/api/cars/${id}`);
    openDialog(renderTemplate("pages/owner/pricing-dialog", {
        "escContent": (esc(car.brand)), "escContent2": (esc(car.model)), "carId": (car.id), "carPriceDay": (car.priceDay), "carWeekendPrice": (car.weekendPrice), "carDeposit": (car.deposit), "carKmLimit": (car.kmLimit), "carDeliveryFee": (car.deliveryFee), "content09": (car.instantBook ? 'checked' : '')
    }));
}
export function maintenanceDialog(id) {
    openDialog(renderTemplate("pages/owner/maintenance-dialog", {
        "id": (id), "defaultStartContent": (defaultStart()), "defaultEndContent": (defaultEnd())
    }));
}
