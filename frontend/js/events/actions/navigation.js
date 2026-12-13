import { scrollAirports } from '../../pages/airports/index.js';
import { closeDialog } from '../../components/modal.js';
import { state } from '../../core/state.js';
import { navbar } from '../../components/navigation.js';
export const navigationActions = {
    'airport-scroll-left': () => scrollAirports(-1),
    'airport-scroll-right': () => scrollAirports(1),
    'close-dialog': () => closeDialog(),
    'mobile-menu': () => {
        state.mobileMenu = !state.mobileMenu;
        const header = document.querySelector('.site-header');
        if (header)
            header.outerHTML = navbar(location.pathname === '/owner' ? 'owner' : location.pathname === '/cars' ? 'cars' : 'home').match(/<header[\s\S]*?<\/header>/)?.[0] || header.outerHTML;
    }
};
