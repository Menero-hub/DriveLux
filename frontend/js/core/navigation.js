import { state } from './state.js';
import { closeDialog } from '../components/modal.js';
import { renderRoute } from './router.js';
export function navigate(path) {
    if (location.pathname + location.search !== path)
        history.pushState(null, '', path);
    state.mobileMenu = false;
    closeDialog();
    window.scrollTo({
        top: 0, behavior: 'instant'
    });
    renderRoute();
}
export function roleHome() { return state.user?.role === 'OWNER' ? '/owner' : state.user?.role === 'ADMIN' ? '/admin' : '/account'; }
