import { state } from '../core/state.js';
import { renderTemplate } from '../core/templates.js';
import { link, site } from './navigation.js';
import { icon } from '../shared/icons.js';
import { esc } from '../shared/format.js';
export function portalNavigation(kind) {
    const entries = kind === 'admin' ? [
        [
            'overview', 'grid', 'Tổng quan'
        ], [
            'cars', 'car', 'Duyệt xe'
        ], [
            'bookings', 'calendar', 'Đơn thuê'
        ], [
            'users', 'users', 'Người dùng'
        ], [
            'settings', 'settings', 'Cấu hình'
        ], [
            'support', 'chat', 'Hỗ trợ khách hàng'
        ], [
            'audit', 'doc', 'Nhật ký'
        ]
    ] : kind === 'owner' ? [
        [
            'overview', 'grid', 'Tổng quan'
        ], [
            'cars', 'car', 'Xe của tôi'
        ], [
            'bookings', 'calendar', 'Yêu cầu thuê'
        ], [
            'new', 'plus', 'Đăng xe mới'
        ]
    ] : [
        [
            'bookings', 'calendar', 'Chuyến đi của tôi'
        ], [
            'favorites', 'heart', 'Xe yêu thích'
        ]
    ];
    return [
        ...entries, [
            'profile', 'users', 'Thông tin tài khoản'
        ]
    ];
}
export function portalLink(kind, tab) { return tab === 'profile' ? '/account?tab=profile' : `${kind === 'admin' ? '/admin' : kind === 'owner' ? '/owner' : '/account'}?tab=${tab}`; }
export function sideMenu(kind, tab) {
    return renderTemplate("components/portal/side-menu-section", {
        "content01": (kind === 'admin' ? 'QUẢN TRỊ NỀN TẢNG' : kind === 'owner' ? 'CỔNG DÀNH CHO CHỦ XE' : 'TÀI KHOẢN CỦA TÔI'), "content02": (portalNavigation(kind).map(([key, ico, name]) => link(portalLink(kind, key), `${icon(ico, 18)} ${name}`, `side-link ${tab === key ? 'active' : ''}`)).join('')), "content03": (link('/cars', `${icon('search', 18)} Khám phá xe`, 'side-link')), "content04": (link('/', `${icon('arrowRight', 18)} Về trang chủ`, 'side-link') + (state.user?.availableRoles?.length === 2 ? `<button class="side-link" data-action="switch-role" data-role="${state.user.role === 'OWNER' ? 'RENTER' : 'OWNER'}">${icon('refresh',18)} Chuyển sang ${state.user.role === 'OWNER' ? 'người thuê' : 'chủ xe'}</button>` : '')), "content05": (icon('logout', 18))
    });
}
export function portal(kind, tab, title, subtitle, body, extra = '') {
    const modeSwitch=state.user?.availableRoles?.length===2 ? `<div class="portal-mode-switch"><span>Đang sử dụng chế độ <strong>${state.user.role==='OWNER'?'Chủ xe':'Người thuê'}</strong></span><button class="btn btn-outline btn-small" data-action="switch-role" data-role="${state.user.role==='OWNER'?'RENTER':'OWNER'}">${icon('refresh',15)} Chuyển sang ${state.user.role==='OWNER'?'người thuê':'chủ xe'}</button></div>` : '';
    const content = `<div class="portal">${sideMenu(kind, tab)}<main class="portal-main"><div class="portal-heading"><div><span class="eyebrow">${kind === 'admin' ? 'ADMINISTRATION' : kind === 'owner' ? 'OWNER STUDIO' : 'MY DRIVELUX'}</span><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${extra}</div>${modeSwitch}${body}</main></div>`;
    site(content, kind);
}
export function portalTabs(kind, tab) { return `<div class="portal-tabs">${portalNavigation(kind).map(([key, ico, text]) => link(portalLink(kind, key), text, `tab-btn ${tab === key ? 'active' : ''}`)).join('')}</div>`; }
export function statCard(iconName, label, value) { return `<div class="stat-card"><span class="stat-icon">${icon(iconName, 20)}</span><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`; }
