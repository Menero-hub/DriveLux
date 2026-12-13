import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalogs } from '../../frontend/js/i18n/catalog.js';
import { languages, LANGUAGE_STORAGE_KEY, validLanguage } from '../../frontend/js/i18n/config.js';
import { translateText, message, formatAmounts } from '../../frontend/js/i18n/translate.js';
import { getLanguage, getLocale, setLanguage, restoreLanguage, subscribeLanguage } from '../../frontend/js/i18n/state.js';
const root = resolve(import.meta.dirname, '../..');
const placeholders = value => [...value.matchAll(/\{([a-zA-Z]\w*)\}/g)].map(match => match[1]).sort();

test('Six locale catalogs have equal nonempty keys and preserve every template placeholder', () => {
    assert.deepEqual(languages.map(item => item.code), ['vi', 'en', 'zh-CN', 'ja', 'ko', 'fr']);
    const keys = Object.keys(catalogs.vi).sort();
    assert.ok(keys.length >= 780);
    for (const language of languages) {
        assert.deepEqual(Object.keys(catalogs[language.code]).sort(), keys);
        for (const key of keys) {
            assert.equal(typeof catalogs[language.code][key], 'string');
            assert.ok(catalogs[language.code][key].trim(), language.code + ': ' + key);
            assert.deepEqual(placeholders(catalogs[language.code][key]), placeholders(key), language.code + ': ' + key);
        }
    }
});
test('Translations cover static and dynamic labels while preserving surrounding whitespace', () => {
    assert.equal(translateText(' Trang chủ ', 'en'), ' Home ');
    assert.equal(translateText('Góc chính diện', 'ja'), '正面');
    assert.equal(translateText('12 xe còn trống', 'en'), '12 available cars');
    assert.equal(translateText('5 chỗ', 'en'), '5 seats');
    assert.equal(translateText('  Trần Minh Anh  ', 'en'), '  Trần Minh Anh  ');
    assert.equal(translateText('My car VN123', 'fr'), 'My car VN123');
    assert.equal(translateText('Tiền thuê (2 ngày)', 'en'), 'Rental (2 day(s))');
    assert.equal(translateText('Trang chủ', 'vi'), 'Trang chủ');
    assert.equal(message('Góc chính diện', {}, 'invalid'), 'Front view');
});
test('VND formatting changes notation only, never currency or amount', () => {
    for (const language of languages.filter(item => item.code !== 'vi')) {
        const value = formatAmounts('3.250.000 ₫', language.code);
        assert.ok(value.includes('VND'), language.code + ': ' + value);
        assert.equal(value.replace(/\D/g, ''), '3250000');
        assert.equal(formatAmounts('0901234567', language.code), '0901234567');
    }
    assert.equal(formatAmounts('3.250.000 ₫', 'vi'), '3.250.000 ₫');
});
test('Language selection persists through storage restore and rejects arbitrary values', () => {
    const store = new Map();
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => store.get(key) ?? null, setItem: (key,value) => store.set(key,value) } });
    try {
        const updates = [];
        const stop = subscribeLanguage(value => updates.push(value));
        assert.equal(setLanguage('ko'), true);
        assert.equal(store.get(LANGUAGE_STORAGE_KEY), 'ko');
        setLanguage('vi', { persist: false });
        restoreLanguage();
        assert.equal(getLanguage(), 'ko');
        assert.equal(getLocale(), 'ko-KR');
        assert.equal(setLanguage('<script>'), false);
        assert.equal(getLanguage(), 'ko');
        store.set(LANGUAGE_STORAGE_KEY, 'invalid');
        restoreLanguage();
        assert.equal(getLanguage(), 'vi');
        assert.ok(updates.includes('ko'));
        stop();
    } finally {
        if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage;
        setLanguage('vi', { persist: false });
    }
});
test('Disabled storage fails safely without blocking language selection', () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('Storage denied'); } });
    try {
        assert.doesNotThrow(() => setLanguage('fr'));
        assert.equal(getLanguage(), 'fr');
        assert.doesNotThrow(() => restoreLanguage());
        assert.equal(getLanguage(), 'vi');
    } finally {
        if (previous) Object.defineProperty(globalThis, 'localStorage', previous); else delete globalThis.localStorage;
    }
});
test('Flags are local SVGs and unsupported locale codes do not select a catalog', () => {
    for (const language of languages) {
        const file = resolve(root, 'frontend' + language.flagSrc);
        assert.equal(existsSync(file), true);
        const source = readFileSync(file, 'utf8');
        assert.match(source, /<svg/);
        assert.doesNotMatch(source, /<script|(?:href|src)=["']https?:|onload=/i);
        assert.equal(validLanguage(language.code), true);
    }
    assert.equal(validLanguage('de'), false);
});
