import { heroSettings } from '../pages/home/hero-slides.js';

export function mountHeroCarousel(element) {
    if (!element) return () => {};
    const slides = [...element.querySelectorAll('[data-hero-slide]')];
    if (slides.length < 2) return () => {};
    const buttons = [...element.querySelectorAll('[data-hero-to]')];
    const toggle = element.querySelector('[data-hero-toggle]');
    const announcement = element.querySelector('[data-hero-announcement]');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    const listeners = new AbortController();
    const pauses = new Set();
    const target = { x: 0, y: 0, scroll: 0 };
    const position = { x: 0, y: 0, scroll: 0 };
    let index = 0;
    let elapsed = 0;
    let frame = null;
    let previousTime = null;
    let alive = true;
    let transition = null;
    let touchStart = null;
    let keyboardInput = false;
    let isVisible = true;

    function playing() {
        return pauses.size === 0 && isVisible && alive;
    }
    function schedule() {
        if (!alive || frame !== null || document.hidden || !isVisible) return;
        previousTime = null;
        frame = requestAnimationFrame(tick);
    }
    function updatePlayback() {
        const manual = pauses.has('manual');
        const isReduced = reduced.matches;
        const label = isReduced ? 'Tự chuyển tắt theo cài đặt giảm chuyển động' : manual ? 'Tiếp tục chuyển bìa tự động' : 'Tạm dừng chuyển bìa tự động';
        element.dataset.heroPlaying = String(playing());
        element.dataset.heroReducedMotion = String(isReduced);
        toggle.setAttribute('aria-label', label);
        toggle.setAttribute('title', label);
        toggle.setAttribute('aria-pressed', String(manual));
        toggle.disabled = isReduced;
        toggle.querySelector('[data-hero-pause-icon]').toggleAttribute('hidden', manual || isReduced);
        toggle.querySelector('[data-hero-play-icon]').toggleAttribute('hidden', !manual && !isReduced);
        previousTime = null;
        schedule();
    }
    function pauseFor(reason, pause) {
        const changed = pause ? !pauses.has(reason) : pauses.has(reason);
        if (!changed) return;
        if (pause) pauses.add(reason);
        else pauses.delete(reason);
        updatePlayback();
    }
    function settleTransition() {
        if (!transition) return;
        const current = transition;
        transition = null;
        current.old.classList.remove('is-exiting');
        current.animations.forEach(animation => animation.cancel());
        element.classList.remove('is-transitioning');
    }
    function goTo(nextIndex, direction = 1, manual = false) {
        if (!alive) return;
        const next = (nextIndex % slides.length + slides.length) % slides.length;
        elapsed = 0;
        previousTime = null;
        element.style.setProperty('--hero-progress', '0');
        if (next === index) {
            schedule();
            return;
        }
        settleTransition();
        const oldSlide = slides[index];
        const newSlide = slides[next];
        oldSlide.classList.remove('is-active');
        oldSlide.classList.add('is-exiting');
        oldSlide.setAttribute('aria-hidden', 'true');
        oldSlide.inert = true;
        newSlide.classList.add('is-active');
        newSlide.setAttribute('aria-hidden', 'false');
        newSlide.inert = false;
        index = next;
        element.dataset.heroIndex = String(index);
        buttons.forEach((button, item) => {
            button.classList.toggle('is-current', item === index);
            button.setAttribute('aria-current', String(item === index));
        });
        if (manual) announcement.textContent = newSlide.getAttribute('aria-label') + '. ' + newSlide.querySelector('.hero-title').textContent;
        const duration = reduced.matches ? 0 : heroSettings.transitionDuration;
        if (duration && typeof oldSlide.animate === 'function') {
            element.classList.add('is-transitioning');
            const options = { duration, easing: 'cubic-bezier(0.22, 0.68, 0.2, 1)', fill: 'both' };
            const outgoing = oldSlide.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-direction * 100}%)` }], options);
            const incoming = newSlide.animate([{ transform: `translateX(${direction * 100}%)` }, { transform: 'translateX(0)' }], options);
            const current = { old: oldSlide, animations: [outgoing, incoming] };
            transition = current;
            Promise.all([outgoing.finished, incoming.finished]).then(() => {
                if (alive && transition === current) settleTransition();
            }).catch(() => {});
        } else {
            oldSlide.classList.remove('is-exiting');
        }
        schedule();
    }
    function tick(time) {
        frame = null;
        if (!alive || document.hidden || !isVisible) {
            previousTime = null;
            return;
        }
        if (reduced.matches !== pauses.has('reduced-motion')) updatePreferences();
        const delta = previousTime === null ? 0 : time - previousTime;
        previousTime = time;
        if (playing()) {
            elapsed += delta;
            if (elapsed >= heroSettings.interval) goTo(index + 1);
            element.style.setProperty('--hero-progress', String(Math.min(1, elapsed / heroSettings.interval)));
        }
        let moving = false;
        for (const axis of ['x', 'y', 'scroll']) {
            const value = reduced.matches ? 0 : target[axis];
            const difference = value - position[axis];
            position[axis] = Math.abs(difference) < 0.05 ? value : position[axis] + difference * 0.1;
            moving ||= Math.abs(difference) >= 0.05;
        }
        element.style.setProperty('--hero-pointer-x', position.x.toFixed(2) + 'px');
        element.style.setProperty('--hero-pointer-y', position.y.toFixed(2) + 'px');
        element.style.setProperty('--hero-scroll-offset', position.scroll.toFixed(2) + 'px');
        if ((playing() || moving) && frame === null) frame = requestAnimationFrame(tick);
    }
    function updateScroll() {
        const bounds = element.getBoundingClientRect();
        target.scroll = reduced.matches ? 0 : Math.min(heroSettings.maxScrollOffset, Math.max(0, -bounds.top) * 0.15);
        schedule();
    }
    function resetPointer() {
        target.x = 0;
        target.y = 0;
        schedule();
    }
    function updatePreferences() {
        if (reduced.matches) {
            settleTransition();
            target.x = target.y = target.scroll = 0;
            position.x = position.y = position.scroll = 0;
            for (const name of ['--hero-pointer-x', '--hero-pointer-y', '--hero-scroll-offset']) element.style.setProperty(name, '0px');
            elapsed = 0;
            element.style.setProperty('--hero-progress', '0');
        }
        pauseFor('reduced-motion', reduced.matches);
        updatePlayback();
        updateScroll();
    }
    element.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.matches('[data-hero-next]')) goTo(index + 1, 1, true);
        else if (button.matches('[data-hero-prev]')) goTo(index - 1, -1, true);
        else if (button.matches('[data-hero-to]')) {
            const next = Number(button.dataset.heroTo);
            goTo(next, next >= index ? 1 : -1, true);
        } else if (button.matches('[data-hero-toggle]')) {
            if (pauses.has('manual')) {
                pauses.delete('manual');
                pauses.delete('focus');
                elapsed = 0;
            } else pauses.add('manual');
            updatePlayback();
        }
    }, { signal: listeners.signal });
    document.addEventListener('keydown', () => { keyboardInput = true; }, { signal: listeners.signal, capture: true });
    document.addEventListener('pointerdown', () => { keyboardInput = false; }, { signal: listeners.signal, capture: true });
    element.addEventListener('focusin', () => {
        if (keyboardInput) pauseFor('focus', true);
    }, { signal: listeners.signal });
    element.addEventListener('focusout', () => {
        queueMicrotask(() => {
            if (alive && !element.contains(document.activeElement)) pauseFor('focus', false);
        });
    }, { signal: listeners.signal });
    element.addEventListener('keydown', event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,textarea,select')) return;
        if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
            event.preventDefault();
            pauseFor('focus', true);
            const direction = event.key === 'ArrowRight' ? 1 : -1;
            goTo(index + direction, direction, true);
        }
    }, { signal: listeners.signal });
    element.addEventListener('pointermove', event => {
        if (reduced.matches || !finePointer.matches || event.pointerType !== 'mouse') return;
        const bounds = element.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
        const y = Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height));
        target.x = (x - 0.5) * heroSettings.maxPointerX * 2;
        target.y = (y - 0.5) * heroSettings.maxPointerY * 2;
        element.style.setProperty('--hero-light-x', `${x * 100}%`);
        element.style.setProperty('--hero-light-y', `${y * 100}%`);
        schedule();
    }, { passive: true, signal: listeners.signal });
    element.addEventListener('pointerleave', resetPointer, { signal: listeners.signal });
    element.addEventListener('touchstart', event => {
        if (event.touches.length !== 1 || event.target.closest('a,button,input,select')) return;
        touchStart = { x: event.touches[0].clientX, y: event.touches[0].clientY };
        pauseFor('touch', true);
    }, { passive: true, signal: listeners.signal });
    element.addEventListener('touchend', event => {
        if (!touchStart) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - touchStart.x;
        const dy = touch.clientY - touchStart.y;
        touchStart = null;
        pauseFor('touch', false);
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
            const direction = dx < 0 ? 1 : -1;
            goTo(index + direction, direction, true);
        }
    }, { passive: true, signal: listeners.signal });
    element.addEventListener('touchcancel', () => { touchStart = null; pauseFor('touch', false); }, { signal: listeners.signal });
    window.addEventListener('scroll', updateScroll, { passive: true, signal: listeners.signal });
    window.addEventListener('resize', updateScroll, { passive: true, signal: listeners.signal });
    document.addEventListener('visibilitychange', () => pauseFor('hidden', document.hidden), { signal: listeners.signal });
    const visibility = new IntersectionObserver(entries => {
        isVisible = entries[0].isIntersecting;
        pauseFor('offscreen', !isVisible);
        if (!isVisible && frame !== null) {
            cancelAnimationFrame(frame);
            frame = null;
            previousTime = null;
        }
        if (isVisible) { updateScroll(); schedule(); }
    }, { threshold: 0 });
    visibility.observe(element);
    const modalState = new MutationObserver(() => pauseFor('dialog', document.body.classList.contains('dialog-open')));
    modalState.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    reduced.addEventListener('change', updatePreferences, { signal: listeners.signal });
    finePointer.addEventListener('change', resetPointer, { signal: listeners.signal });
    pauseFor('hidden', document.hidden);
    pauseFor('dialog', document.body.classList.contains('dialog-open'));
    updatePreferences();
    return () => {
        alive = false;
        listeners.abort();
        visibility.disconnect();
        modalState.disconnect();
        settleTransition();
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
    };
}
