import { aboutPage } from '../pages/about/index.js';
import { airportsPage } from '../pages/airports/index.js';
import { closeDialog } from '../components/modal.js';
import { root, state } from './state.js';
import { navbar, site } from '../components/navigation.js';
import { homePage, mountHomePage } from '../pages/home/index.js';
import { listingPage } from '../pages/vehicles/listing.js';
import { detailPage, refreshQuote } from '../pages/vehicles/detail.js';
import { accountPage } from '../pages/renter/index.js';
import { ownerPage } from '../pages/owner/index.js';
import { adminPage } from '../pages/admin/index.js';
import { bookingPage } from '../pages/bookings/index.js';
import { emptyState, toast } from '../components/feedback.js';
import { syncSupportChat } from '../components/support-chat.js';
let disposeHome = () => {};
export async function renderRoute() {
    disposeHome();
    disposeHome = () => {};
    closeDialog();
    syncSupportChat();
    state.detailGallery = null;
    const version = ++state.routeVersion;
    const path = location.pathname;
    root.innerHTML = navbar(path === '/' ? 'home' : path.startsWith('/cars') ? 'cars' : path.startsWith('/owner') ? 'owner' : '') + `<div class="container" style="min-height:50vh;display:flex;justify-content:center;align-items:center"><span class="spinner"></span></div>`;
    try {
        if (path === '/') {
            const html = await homePage();
            if (version !== state.routeVersion)
                return;
            site(html, 'home');
            disposeHome = mountHomePage(root);
        }
        else if(path==='/about') site(aboutPage(),'about');
        else if(path==='/airports') { const html=await airportsPage(); if(version!==state.routeVersion)return; site(html,'airports'); }
        else if (path === '/cars') {
            const html = await listingPage();
            if (version !== state.routeVersion)
                return;
            site(html, 'cars');
        }
        else if (/^\/cars\/\d+$/.test(path)) {
            const html = await detailPage(Number(path.split('/')[2]));
            if (version !== state.routeVersion)
                return;
            site(html, 'cars');
            refreshQuote();
        }
        else if (path === '/account') {
            await accountPage();
        }
        else if (path === '/owner') {
            await ownerPage();
        }
        else if (path === '/admin') {
            await adminPage();
        }
        else if (/^\/bookings\/\d+$/.test(path)) {
            await bookingPage(Number(path.split('/')[2]));
        }
        else
            site(`<section class="section"><div class="container">${emptyState('Không tìm thấy trang', 'Đường dẫn yêu cầu không tồn tại hoặc đã được thay đổi.', 'Về trang chủ', '/')}</div></section>`);
        document.querySelectorAll('.support-thread-messages').forEach(list => { list.scrollTop = list.scrollHeight; });
        if (location.hash) {
            setTimeout(() => document.querySelector(location.hash)?.scrollIntoView({
                behavior: 'smooth', block: 'start'
            }), 40);
        }
    }
    catch (e) {
        if (version !== state.routeVersion)
            return;
        site(`<section class="section"><div class="container">${emptyState('Không tải được dữ liệu', e.message, 'Về trang chủ', '/')}</div></section>`);
        toast(e.message, true);
    }
}
