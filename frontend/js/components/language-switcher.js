import { languages, languageInfo } from '../i18n/config.js';
import { getLanguage, setLanguage, subscribeLanguage } from '../i18n/state.js';
import { icon } from '../shared/icons.js';
let bound = false;
export function languageSwitcher() {
    const selected = languageInfo(getLanguage());
    return `<div class="language-switcher"><button type="button" class="language-trigger" aria-expanded="false" aria-controls="language-panel" aria-label="Chọn ngôn ngữ" data-language-toggle><img class="language-flag" src="${selected.flagSrc}" alt="" width="24" height="16"/><span class="language-short" translate="no">${selected.short}</span><svg width="12" height="12" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 8 5 5 5-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></button><div id="language-panel" class="language-panel" hidden><div class="language-panel-heading"><strong>Ngôn ngữ hiển thị</strong><span>Chọn ngôn ngữ của bạn</span></div><ul class="language-options">${languages.map(item => `<li><button type="button" class="language-option${item.code === selected.code ? ' is-selected' : ''}" data-language="${item.code}" lang="${item.code}" aria-pressed="${item.code === selected.code}" translate="no"><img class="language-flag" src="${item.flagSrc}" alt="" width="27" height="18"/><span class="language-option-label"><strong>${item.nativeName}</strong><small>${item.name}</small></span><span class="language-check" aria-hidden="true">${icon('check', 17)}</span></button></li>`).join('')}</ul><p class="language-note">Giá bằng VND · Giờ Việt Nam (UTC+7)</p></div></div>`;
}
function closePicker(returnFocus = false) {
    const toggle = document.querySelector('[data-language-toggle]'), panel = document.getElementById('language-panel');
    if (!toggle || !panel) return;
    toggle.setAttribute('aria-expanded', 'false');
    panel.hidden = true;
    if (returnFocus) toggle.focus({ preventScroll: true });
}
function refreshPicker() {
    const current = languageInfo(getLanguage()), trigger = document.querySelector('[data-language-toggle]');
    if (trigger) {
        trigger.querySelector('img').src = current.flagSrc;
        trigger.querySelector('.language-short').textContent = current.short;
    }
    for (const option of document.querySelectorAll('[data-language]')) {
        const selected = option.dataset.language === current.code;
        option.setAttribute('aria-pressed', String(selected));
        option.classList.toggle('is-selected', selected);
    }
}
export function bindLanguageSwitcher() {
    if (bound) return;
    bound = true;
    if (!document.getElementById('language-announcement')) {
        const region = document.createElement('div');
        region.id = 'language-announcement';
        region.className = 'language-announcement';
        region.setAttribute('aria-live', 'polite');
        region.setAttribute('aria-atomic', 'true');
        region.setAttribute('translate', 'no');
        document.body.append(region);
    }
    subscribeLanguage(refreshPicker);
    document.addEventListener('click', event => {
        const toggle = event.target.closest('[data-language-toggle]');
        if (toggle) {
            const panel = document.getElementById('language-panel');
            panel.hidden = !panel.hidden;
            toggle.setAttribute('aria-expanded', String(!panel.hidden));
            return;
        }
        const option = event.target.closest('[data-language]');
        if (option) {
            setLanguage(option.dataset.language);
            closePicker(true);
            document.getElementById('language-announcement').textContent = languageInfo(getLanguage()).announcement;
            return;
        }
        if (!event.target.closest('.language-switcher')) closePicker();
    });
    document.addEventListener('keydown', event => {
        const panel = document.getElementById('language-panel'), trigger = document.querySelector('[data-language-toggle]');
        if (!panel || panel.hidden) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            closePicker(true);
            return;
        }
        if (!event.target.closest('.language-switcher')) return;
        const options = [...panel.querySelectorAll('[data-language]')];
        const index = options.indexOf(document.activeElement);
        let next;
        if (event.key === 'ArrowDown') next = (index + 1) % options.length;
        else if (event.key === 'ArrowUp') next = (index <= 0 ? options.length : index) - 1;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = options.length - 1;
        if (next !== undefined) { event.preventDefault(); options[next].focus(); }
    });
    document.addEventListener('focusin', event => { if (!event.target.closest('.language-switcher')) closePicker(); });
    window.addEventListener('popstate', () => closePicker());
}
