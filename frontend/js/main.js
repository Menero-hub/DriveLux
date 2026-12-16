import { bindCurrency } from './pages/payments/currency.js';
import { initializeI18n } from './i18n/dom.js';
import { bindLanguageSwitcher } from './components/language-switcher.js';
import { api } from './core/api.js';
import { root, state } from './core/state.js';
import { renderRoute } from './core/router.js';
import { icon } from './shared/icons.js';
import { esc } from './shared/format.js';
import { loadTemplates } from './core/templates.js';
import { bindEvents } from './events/index.js';
import { mountSupportChat } from './components/support-chat.js';
import { bindPasswordEyes } from './components/password-eye.js';
export async function init() {
    try {
        const [a, b] = await Promise.all([
            api('/api/auth/me'), api('/api/meta')
        ]);
        state.user = a.user;
        state.meta = b;
        await renderRoute();
    }
    catch (e) {
        root.innerHTML = `<div class="container" style="padding-top:110px;text-align:center">${icon('info', 36)}<h2>Không kết nối được hệ thống</h2><p class="muted">${esc(e.message)}</p><p>Khởi động máy chủ bằng <code>npm start</code>, sau đó tải lại trang.</p></div>`;
    }
}
try {
    initializeI18n();
    bindLanguageSwitcher();
    bindCurrency();
    await loadTemplates();
    bindEvents();
    bindPasswordEyes();
    await init();
    mountSupportChat();
}
catch (error) {
    root.textContent = 'Không tải được giao diện. Hãy tải lại trang. ' + error.message;
    console.error(error);
}
