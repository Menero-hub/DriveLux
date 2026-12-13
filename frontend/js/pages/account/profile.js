import { state } from '../../core/state.js';
import { portal, portalTabs } from '../../components/portal.js';
import { renderTemplate } from '../../core/templates.js';
import { esc } from '../../shared/format.js';
import { badge } from '../../shared/status.js';
import { icon } from '../../shared/icons.js';
import { openDialog } from '../../components/modal.js';
export function profilePage() {
    const u = state.user, kind = u.role === 'ADMIN' ? 'admin' : u.role === 'OWNER' ? 'owner' : 'account';
    const roleLabel = {
        RENTER: 'Người thuê xe', OWNER: 'Chủ xe', ADMIN: 'Quản trị viên'
    }[u.role] || u.role;
    const notice = !u.verified && u.role !== 'ADMIN' ? `<div class="dev-notice" style="margin-top:19px">${u.role === 'OWNER' ? 'Hồ sơ cần được quản trị viên xác minh trước khi đăng xe cho thuê.' : 'Hồ sơ cần được quản trị viên xác minh trước khi đặt xe.'}</div>` : '';
    const body = portalTabs(kind, 'profile') + renderTemplate("pages/account/profile/profile-page", {
        "escContent": (esc(u.fullName.slice(0, 1).toUpperCase())), "escContent2": (esc(u.fullName)), "escContent3": (esc(u.email)), "badgeContent": (badge(roleLabel, 'blue')), "content05": (u.verified ? badge('Đã được xác minh', 'green') : badge('Chờ xác minh', 'gold')), "escContent6": (esc(u.fullName)), "escContent7": (esc(u.email)), "escContent8": (esc(u.phone)), "iconLock": (icon('lock', 16)), "notice": (notice)
    });
    portal(kind, 'profile', 'Thông tin tài khoản', 'Quản lý thông tin cá nhân và bảo mật tài khoản của bạn', body);
}
export function passwordDialog() { openDialog(renderTemplate("pages/account/profile/password-dialog", {})); }
