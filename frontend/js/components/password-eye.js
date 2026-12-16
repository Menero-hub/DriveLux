import { icon } from '../shared/icons.js';
// Adds an eye button to every password field: press and hold to see the password, release to hide it again.
const LABEL = 'Giữ để xem mật khẩu';
function enhance(input) {
    if (input.dataset.eye) return;
    input.dataset.eye = '1';
    const wrapper = document.createElement('div');
    wrapper.className = 'password-field';
    input.replaceWith(wrapper);
    wrapper.append(input);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'password-eye';
    button.setAttribute('aria-label', LABEL);
    button.setAttribute('aria-pressed', 'false');
    button.title = LABEL;
    button.innerHTML = icon('eye', 18);
    wrapper.append(button);
    const show = event => {
        // Keep the cursor in the password box while the eye is held.
        event?.preventDefault?.();
        input.type = 'text';
        button.innerHTML = icon('eyeOff', 18);
        button.setAttribute('aria-pressed', 'true');
        button.classList.add('holding');
    };
    const hide = () => {
        if (input.type === 'password') return;
        input.type = 'password';
        button.innerHTML = icon('eye', 18);
        button.setAttribute('aria-pressed', 'false');
        button.classList.remove('holding');
    };
    button.addEventListener('pointerdown', event => {
        button.setPointerCapture?.(event.pointerId);
        show(event);
    });
    button.addEventListener('mousedown', event => event.preventDefault());
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(type => button.addEventListener(type, hide));
    button.addEventListener('contextmenu', event => event.preventDefault());
    // Keyboard users: hold Space or Enter on the eye button.
    button.addEventListener('keydown', event => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) show(event); });
    button.addEventListener('keyup', event => { if (event.key === ' ' || event.key === 'Enter') hide(); });
    input.form?.addEventListener('submit', hide);
}
export function bindPasswordEyes() {
    const scan = root => root.querySelectorAll?.('input[type="password"]:not([data-eye])').forEach(enhance);
    scan(document);
    new MutationObserver(records => records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType !== 1) return;
        if (node.matches('input[type="password"]')) enhance(node);
        else scan(node);
    }))).observe(document.body, { childList: true, subtree: true });
}
