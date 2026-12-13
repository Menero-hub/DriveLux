import { api } from '../../core/api.js';
import { state } from '../../core/state.js';
import { emptyState, noAccess, notLogged } from '../../components/feedback.js';
import { profilePage } from '../account/profile.js';
import { portal, portalTabs } from '../../components/portal.js';
import { bookingCard } from '../../components/booking-card.js';
import { carCard } from '../../components/vehicle-card.js';
import { link } from '../../components/navigation.js';
import { icon } from '../../shared/icons.js';
export async function accountPage() {
    const { user } = await api('/api/auth/me');
    state.user = user;
    if (!state.user)
        return notLogged('Thông tin tài khoản');
    const tab = new URLSearchParams(location.search).get('tab') || (state.user.role === 'RENTER' ? 'bookings' : 'profile');
    if (tab === 'profile')
        return profilePage();
    if (state.user.role !== 'RENTER')
        return noAccess('Chỉ tài khoản người thuê truy cập khu vực chuyến đi và xe yêu thích');
    let body = portalTabs('account', tab);
    if (tab === 'bookings') {
        const { bookings } = await api('/api/me/bookings');
        body += bookings.length ? `<div class="book-list">${bookings.map(bookingCard).join('')}</div>` : emptyState('Chưa có chuyến đi', 'Khám phá những chiếc xe phù hợp và bắt đầu hành trình đầu tiên.', 'Tìm xe ngay');
    }
    else if (tab === 'favorites') {
        const { cars } = await api('/api/me/favorites');
        body += cars.length ? `<div class="car-grid">${cars.map(carCard).join('')}</div>` : emptyState('Chưa lưu xe nào', 'Chạm biểu tượng trái tim trên xe để lưu lại những lựa chọn yêu thích.', 'Khám phá xe');
    }
    else
        return noAccess('Không tìm thấy mục tài khoản được yêu cầu');
    portal('account', tab, 'Tài khoản của tôi', 'Quản lý thông tin và hành trình của bạn', body, link('/cars', ` ${icon('search', 15)} Tìm xe`, 'btn btn-dark'));
}
