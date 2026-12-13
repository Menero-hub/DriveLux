import { dialogRoot, state } from '../core/state.js';
import { icon } from '../shared/icons.js';
export function openDialog(content, wide = false, variant = '') {
    if (!dialogRoot.firstElementChild)
        state.dialogReturnFocus = document.activeElement;
    state.galleryOpen = variant === 'modal-gallery';
    document.body.classList.add('dialog-open');
    dialogRoot.innerHTML = `<div class="modal-backdrop" data-overlay><div class="modal ${wide ? 'modal-wide' : ''} ${variant}" role="dialog" aria-modal="true" tabindex="-1"><button class="modal-close" data-action="close-dialog" aria-label="Đóng">${icon('x', 19)}</button>${content}</div></div>`;
    const modal = dialogRoot.querySelector('.modal'), heading = modal.querySelector('h2');
    if (heading) {
        heading.id = 'dialog-title';
        modal.setAttribute('aria-labelledby', heading.id);
    }
    else
        modal.setAttribute('aria-label', 'Hộp thoại');
    (modal.querySelector('input:not([type=hidden]),button:not(.modal-close)') || modal).focus();
}
export function closeDialog() {
    const wasOpen = !!dialogRoot.firstElementChild;
    dialogRoot.innerHTML = '';
    state.galleryOpen = false;
    state.galleryTouch = null;
    document.body.classList.remove('dialog-open');
    if (wasOpen && state.dialogReturnFocus?.isConnected)
        state.dialogReturnFocus.focus({
            preventScroll: true
        });
    state.dialogReturnFocus = null;
}
