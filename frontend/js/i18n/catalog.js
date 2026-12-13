import { paymentCatalogs } from './payment-catalog.js';
import { supportCatalogs } from './support-catalog.js';
import vi from './locales/vi.js';
import en from './locales/en.js';
import zh from './locales/zh-CN.js';
import ja from './locales/ja.js';
import ko from './locales/ko.js';
import fr from './locales/fr.js';
export const catalogs = Object.freeze(Object.fromEntries(Object.entries({ vi, en, 'zh-CN': zh, ja, ko, fr }).map(([code, entries]) => [code, {...entries, ...paymentCatalogs[code], ...supportCatalogs[code]}])));
