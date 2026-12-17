import { updateInstructions } from '../pages/payments/index.js';
import { closeDialog } from '../components/modal.js';
import { actionHandlers } from './actions/index.js';
import { toast } from '../components/feedback.js';
import { navigate } from '../core/navigation.js';
import { dialogRoot, state } from '../core/state.js';
import { selectGalleryImage } from '../components/gallery.js';
import { refreshQuote } from '../pages/vehicles/detail.js';
import { formHandlers } from './forms/index.js';
import { renderRoute } from '../core/router.js';
import { hideSearchSuggestions, refreshListingLive, updateSearchSuggestions } from '../pages/vehicles/listing.js';
import { handlePhotoInputChange } from '../pages/owner/photos.js';
let searchDebounceTimer = null;
export function bindEvents() {
    document.addEventListener('click', async (event) => {
        if (!event.target.closest('.search-suggest-wrap')) {
            hideSearchSuggestions();
        }
        const overlay = event.target.closest('[data-overlay]');
        if (overlay && event.target === overlay) {
            closeDialog();
            return;
        }
        const el = event.target.closest('[data-action]');
        if (el) {
            event.preventDefault();
            const name = el.dataset.action;
            if (actionHandlers[name]) {
                try {
                    await actionHandlers[name](el);
                }
                catch (e) {
                    toast(e.message, true);
                }
            }
            return;
        }
        const anchor = event.target.closest('a[data-link]');
        if (anchor) {
            const u = new URL(anchor.href);
            if (u.origin === location.origin) {
                event.preventDefault();
                navigate(u.pathname + u.search + u.hash);
            }
        }
    });
    document.addEventListener('keydown', event => {
        const modal = dialogRoot.querySelector('.modal');
        if (!modal)
            return;
        if (event.key === 'Escape') {
            event.preventDefault();
            closeDialog();
            return;
        }
        if (state.galleryOpen && [
            'ArrowLeft', 'ArrowRight'
        ].includes(event.key)) {
            event.preventDefault();
            selectGalleryImage(state.galleryIndex + (event.key === 'ArrowRight' ? 1 : -1));
            return;
        }
        if (event.key === 'Tab') {
            const focusable = [
                ...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')
            ].filter(element => element.getClientRects().length);
            const first = focusable[0], last = focusable[focusable.length - 1];
            if (!first) {
                event.preventDefault();
                modal.focus();
            }
            else if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
                event.preventDefault();
                last.focus();
            }
            else if (!event.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
                event.preventDefault();
                first.focus();
            }
        }
    });
    document.addEventListener('touchstart', event => {
        if (!state.galleryOpen || !event.target.closest('.lightbox-stage') || event.target.closest('button'))
            return;
        const touch = event.touches[0];
        state.galleryTouch = {
            x: touch.clientX, y: touch.clientY
        };
    }, {
        passive: true
    });
    document.addEventListener('touchend', event => {
        if (!state.galleryOpen || !state.galleryTouch)
            return;
        const touch = event.changedTouches[0], dx = touch.clientX - state.galleryTouch.x, dy = touch.clientY - state.galleryTouch.y;
        state.galleryTouch = null;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3)
            selectGalleryImage(state.galleryIndex + (dx < 0 ? 1 : -1));
    }, {
        passive: true
    });
    document.addEventListener('touchcancel', () => { state.galleryTouch = null; }, {
        passive: true
    });
    document.addEventListener('focusin', event => {
        if (event.target.matches('[data-search-input]')) {
            updateSearchSuggestions(event.target.value);
        }
    });
    document.addEventListener('input', event => {
        if (event.target.matches('[data-search-input]')) {
            updateSearchSuggestions(event.target.value);
            const filterForm = event.target.closest('form[data-form="filters"]');
            if (filterForm) {
                clearTimeout(searchDebounceTimer);
                searchDebounceTimer = setTimeout(() => {
                    refreshListingLive(filterForm, { pushHistory: false });
                }, 200);
            }
        }
    });
    document.addEventListener('change', event => {
        if (event.target.matches('[data-car-photo-input]')) {
            handlePhotoInputChange(event.target);
            return;
        }
        if (event.target.closest('form[data-form="payment-choice"]') && event.target.matches('[name="timing"],[name="method"]')) updateInstructions(event.target.form);
        if (event.target.closest('form[data-form="book"]'))
            refreshQuote();
        const filterForm = event.target.closest('form[data-form="filters"]');
        if (filterForm && (event.target.matches('select') || event.target.matches('input[type="datetime-local"]'))) {
            if (event.target.matches('input[type="datetime-local"]')) {
                const s = filterForm.elements.start?.value, e = filterForm.elements.end?.value;
                if ((s && !e) || (!s && e)) return;
            }
            refreshListingLive(filterForm, { pushHistory: true });
            return;
        }
        if (event.target.matches('[data-sort]')) {
            const activeFilterForm = document.querySelector('form[data-form="filters"]');
            if (activeFilterForm) {
                refreshListingLive(activeFilterForm, { pushHistory: true });
                return;
            }
            const qs = new URLSearchParams(location.search);
            qs.set('sort', event.target.value);
            qs.delete('page');
            navigate('/cars?' + qs.toString());
        }
    });
    document.addEventListener('submit', async (event) => {
        const form = event.target.closest('form[data-form]');
        if (!form)
            return;
        event.preventDefault();
        const type = form.dataset.form, data = Object.fromEntries(new FormData(form).entries());
        const submit = form.querySelector('button[type="submit"]');
        if (submit)
            submit.disabled = true;
        try {
            if (formHandlers[type])
                await formHandlers[type](form, data, type);
        }
        catch (e) {
            toast(e.message, true);
        }
        finally {
            if (submit && submit.isConnected)
                submit.disabled = false;
        }
    });
    window.addEventListener('popstate', () => renderRoute());
}
