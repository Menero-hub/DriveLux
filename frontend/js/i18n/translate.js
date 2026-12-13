import { catalogs } from './catalog.js';
import { languageInfo } from './config.js';
import { getLanguage } from './state.js';
const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = Object.keys(catalogs.vi).filter(key => /\{[a-zA-Z]\w*\}/.test(key)).map(key => {
    const names = [];
    let source = '', offset = 0;
    for (const match of key.matchAll(/\{([a-zA-Z]\w*)\}/g)) {
        source += escapeRegExp(key.slice(offset, match.index));
        source += /^(count|number|index|days|hours|percent|km|total)$/.test(match[1]) ? '(\\d[\\d.,]*)' : '(.+?)';
        names.push(match[1]);
        offset = match.index + match[0].length;
    }
    source += escapeRegExp(key.slice(offset));
    return { key, names, expression: new RegExp('^' + source + '$', 'u') };
});
export function message(key, values = {}, language = getLanguage()) {
    const template = catalogs[language]?.[key] ?? catalogs.en[key] ?? key;
    return template.replace(/\{([a-zA-Z]\w*)\}/g, (token, name) => Object.hasOwn(values, name) ? String(values[name]) : token);
}
export function formatAmounts(text, language) {
    if (language === 'vi') return text;
    return text.replace(/(-?\d+(?:\.\d{3})*)[\u0020\u00a0\u202f]*₫/g, (_match, amount) => new Intl.NumberFormat(languageInfo(language).locale, {
        style: 'currency', currency: 'VND', currencyDisplay: 'code', maximumFractionDigits: 0
    }).format(Number(amount.replaceAll('.', ''))));
}
export function translateText(value, language = getLanguage()) {
    const source = String(value ?? '');
    if (language === 'vi') return source;
    const normalized = source.replace(/\s+/g, ' ').trim();
    if (!normalized) return source;
    let translation = catalogs[language]?.[normalized] ?? catalogs.en[normalized];
    if (translation === undefined && normalized.length < 2500) {
        for (const pattern of patterns) {
            const match = normalized.match(pattern.expression);
            if (!match) continue;
            const values = Object.fromEntries(pattern.names.map((name, index) => [name, catalogs[language]?.[match[index + 1]] ?? match[index + 1]]));
            translation = message(pattern.key, values, language);
            break;
        }
    }
    if (translation === undefined && normalized.includes(' · ')) {
        const parts = normalized.split(' · ');
        const rendered = parts.map(part => translateText(part, language));
        if (rendered.some((part, index) => part !== parts[index])) translation = rendered.join(' · ');
    }
    if (translation === undefined) return formatAmounts(source, language);
    return source.match(/^\s*/)[0] + formatAmounts(translation, language) + source.match(/\s*$/)[0];
}
