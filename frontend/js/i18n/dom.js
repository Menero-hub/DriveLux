import { getLanguage, getLocale, restoreLanguage, setLanguage, subscribeLanguage } from './state.js';
import { LANGUAGE_STORAGE_KEY, DEFAULT_LANGUAGE, validLanguage } from './config.js';
import { translateText } from './translate.js';
const ignored = 'script,style,textarea,input,code,pre,[translate="no"],[data-i18n-ignore],[data-localized-time],.logo,.nav-account-name';
const attributes = ['placeholder', 'aria-label', 'aria-roledescription', 'title', 'alt', 'content'];
const records = new WeakMap();
let observer;
let installed = false;
function translated(node, slot, current) {
    let slots = records.get(node);
    if (!slots) { slots = new Map(); records.set(node, slots); }
    let record = slots.get(slot);
    if (!record || record.output !== current) record = { source: current, output: current };
    record.output = translateText(record.source);
    slots.set(slot, record);
    return record.output;
}
function translateNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
        const parent = node.parentElement;
        if (!parent || parent.closest(ignored)) return;
        if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.textContent);
        const next = translated(node, 'text', node.nodeValue);
        if (node.nodeValue !== next) node.nodeValue = next;
        return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest('[translate="no"],[data-i18n-ignore]')) return;
    if (node.hasAttribute('data-localized-time')) {
        try {
            const options = JSON.parse(node.dataset.timeOptions || '{}');
            node.textContent = new Intl.DateTimeFormat(getLocale(), { timeZone: 'Asia/Ho_Chi_Minh', ...options }).format(new Date(node.getAttribute('datetime')));
        } catch {}
        return;
    }
    if (node.matches('script,style,code,pre,.logo,.nav-account-name')) return;
    for (const name of attributes) {
        if (!node.hasAttribute(name) || (name === 'content' && !node.matches('meta[name="description"]'))) continue;
        const current = node.getAttribute(name), next = translated(node, name, current);
        if (next !== current) node.setAttribute(name, next);
    }
}
export function translateTree(root = document.body) {
    if (!root) return;
    translateNode(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            if (node.nodeType === Node.ELEMENT_NODE && node.matches('script,style,code,pre,[translate="no"],[data-i18n-ignore],.logo,.nav-account-name')) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
        }
    });
    while (walker.nextNode()) translateNode(walker.currentNode);
}
function observe() {
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attributes });
}
function batchTranslate(roots) {
    observer?.disconnect();
    try {
        for (const node of roots) if (node.isConnected) translateTree(node);
    } finally { if (observer) observe(); }
}
export function initializeI18n() {
    if (installed) return;
    installed = true;
    restoreLanguage();
    observer = new MutationObserver(mutations => {
        const roots = new Set();
        for (const mutation of mutations) {
            if (mutation.type === 'childList') for (const node of mutation.addedNodes) roots.add(node);
            else roots.add(mutation.target);
        }
        batchTranslate([...roots].filter(node => ![...roots].some(parent => parent !== node && parent.contains(node))));
    });
    batchTranslate([document.documentElement]);
    subscribeLanguage(() => batchTranslate([document.documentElement]));
    window.addEventListener('storage', event => {
        if (event.key === LANGUAGE_STORAGE_KEY) setLanguage(validLanguage(event.newValue) ? event.newValue : DEFAULT_LANGUAGE, { persist: false });
    });
}
