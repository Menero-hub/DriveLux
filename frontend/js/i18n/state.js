import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, validLanguage, languageInfo } from './config.js';
let language = DEFAULT_LANGUAGE;
const listeners = new Set();
export function getLanguage() { return language; }
export function getLocale() { return languageInfo(language).locale; }
export function subscribeLanguage(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}
export function setLanguage(value, { persist = true } = {}) {
    if (!validLanguage(value)) return false;
    const changed = language !== value;
    language = value;
    if (typeof document !== 'undefined') document.documentElement.lang = language;
    if (persist) {
        try { globalThis.localStorage?.setItem(LANGUAGE_STORAGE_KEY, language); } catch {}
    }
    if (changed) for (const listener of listeners) listener(language);
    return true;
}
export function restoreLanguage() {
    let saved;
    try { saved = globalThis.localStorage?.getItem(LANGUAGE_STORAGE_KEY); } catch {}
    setLanguage(validLanguage(saved) ? saved : DEFAULT_LANGUAGE, { persist: false });
}
