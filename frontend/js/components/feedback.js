import { icon } from '../shared/icons.js';
import { esc } from '../shared/format.js';
import { link, site } from './navigation.js';
import { roleHome } from '../core/navigation.js';
export function toast(msg, error = false) { const el = document.createElement('div'); el.className = `toast ${error ? 'error' : ''}`; el.innerHTML = icon(error ? 'info' : 'circleCheck', 19) + `<span>${esc(msg)}</span>`; document.getElementById('toast-region').append(el); setTimeout(() => el.remove(), 4700); }
export function emptyState(title, message, btnText = '', path = '/cars') { return `<div class="empty-state">${icon('car', 43)}<h3>${esc(title)}</h3><p>${esc(message)}</p>${btnText ? link(path, btnText, 'btn btn-dark') : ''}</div>`; }
export function noAccess(message) { return site(`<section class="section"><div class="container">${emptyState('Không có quyền truy cập', message, 'Về khu vực của tôi', roleHome())}</div></section>`); }
export function notLogged(title) { site(`<section class="section"><div class="container" style="max-width:710px">${emptyState(title, 'Đăng nhập để quản lý thông tin cá nhân và các chuyến đi của bạn.')}<div style="text-align:center;margin-top:20px"><button class="btn btn-primary" data-action="login">Đăng nhập ngay</button></div></div></section>`); }
