import { languageSwitcher } from './language-switcher.js';
import { esc } from '../shared/format.js';
import { icon } from '../shared/icons.js';
import { root, state } from '../core/state.js';
import { renderTemplate } from '../core/templates.js';
import { roleHome } from '../core/navigation.js';
export function link(path, label, cls = '') { return `<a data-link href="${esc(path)}" class="${cls}">${label}</a>`; }
export function logo() { return `${icon('car', 29)}<span>drive<span class="lux">lux.</span></span>`; }
export function navbar(active = '') {
    const user = state.user, role = user?.role, owner = role === 'OWNER', admin = role === 'ADMIN', renter = role === 'RENTER';
    return renderTemplate("components/navigation/navbar", {
        "linkContent": (link('/', `<div class="logo"><div class="logo-mark">${logo().slice(0, logo().indexOf('<span>'))}</div><span>drive<span class="lux">lux.</span></span></div>`)), "linkContent2": (link('/', 'Trang chủ', active === 'home' ? 'active' : '')), "linkContent3": (link('/cars', 'Khám phá xe', active === 'cars' ? 'active' : '')), "linkContent4": (link('/#steps', 'Hướng dẫn thuê xe')), "content05": (link('/owner', 'Dành cho chủ xe', active === 'owner' ? 'active' : '') + link('/about','Về DriveLux',active==='about'?'active':'')), "content06": (user ? `${link('/account?tab=profile', `<span class="avatar">${esc(user.fullName.slice(0, 1).toUpperCase())}</span><span class="nav-account-name" title="${esc(user.fullName)}">${esc(user.fullName)}</span>`, 'nav-account')}${admin ? link('/admin', 'Quản trị', 'btn btn-primary btn-small') : owner ? link('/owner?tab=new', 'Đăng xe cho thuê', 'btn btn-primary btn-small') : ''}` : `<button class="btn btn-ghost" data-action="login">Đăng nhập</button><button class="btn btn-primary btn-small" data-action="register">Tạo tài khoản ${icon('arrow', 14)}</button>`), "languageSwitcher": languageSwitcher(), "iconContent": (icon(state.mobileMenu ? 'x' : 'menu', 25)), "content08": (state.mobileMenu ? `<nav class="mobile-nav">${link('/', 'Trang chủ')}${link('/cars', 'Khám phá xe')}${link('/#steps', 'Hướng dẫn thuê xe')}${link('/owner', 'Dành cho chủ xe')}${link('/about','Về DriveLux')}${owner ? link('/owner?tab=new','Đăng xe cho thuê') : ''}${user ? link('/account?tab=profile', 'Thông tin tài khoản') + link(roleHome(), admin ? 'Quản trị' : owner ? 'Trang chủ xe' : 'Chuyến đi của tôi') : ''}${user ? '<button class="btn btn-ghost" data-action="logout">Đăng xuất</button>' : '<button class="btn btn-ghost" data-action="login">Đăng nhập</button>'}</nav>` : '')
    });
}
export function footer() {
    const role = state.user?.role;
    return renderTemplate("components/navigation/footer", {
        "iconCar": (icon('car', 26)), "linkContent": (link('/cars', 'Tất cả xe')), "linkContent3": (link('/cars?category=SUV', 'Xe SUV')), "linkContent4": (link('/cars?category=Hạng%20sang', 'Xe hạng sang')), "linkContent5": (link('/cars?category=Xe%20điện', 'Xe điện')), "linkContent6": (link('/#steps', 'Hướng dẫn thuê xe')), "content07": (link('/owner', 'Dành cho chủ xe') + link('/airports','Giao xe tại sân bay') + (role === 'OWNER' ? link('/owner?tab=new', 'Đăng xe cho thuê') : '')), "content08": (role === 'RENTER' ? link('/account', 'Chuyến đi của tôi') : ''), "content09": (role === 'ADMIN' ? link('/admin', 'Quản trị') : ''), "linkContent10": (link('/#faq', 'Câu hỏi thường gặp'))
    });
}
export function site(page, active = '') { root.innerHTML = navbar(active) + page + footer(); document.title = `DriveLux — ${active === 'home' ? 'Mỗi hành trình, một trải nghiệm mới' : active === 'cars' ? 'Khám phá xe' : active==='about'?'Về DriveLux':active==='airports'?'Giao xe tại sân bay':'Thuê xe tự lái'}`; }
