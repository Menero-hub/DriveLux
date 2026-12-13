export const LANGUAGE_STORAGE_KEY = 'drivelux.language';
export const DEFAULT_LANGUAGE = 'vi';
export const languages = Object.freeze([
    { code: 'vi', locale: 'vi-VN', nativeName: 'Tiếng Việt', name: 'Vietnamese', short: 'VI', flag: 'vn', flagSrc: '/picture/flags/vn.svg', announcement: 'Đã chuyển sang Tiếng Việt.' },
    { code: 'en', locale: 'en-GB', nativeName: 'English', name: 'English', short: 'EN', flag: 'gb', flagSrc: '/picture/flags/gb.svg', announcement: 'Language changed to English.' },
    { code: 'zh-CN', locale: 'zh-CN', nativeName: '简体中文', name: 'Chinese · Simplified', short: '中文', flag: 'cn', flagSrc: '/picture/flags/cn.svg', announcement: '已切换为简体中文。' },
    { code: 'ja', locale: 'ja-JP', nativeName: '日本語', name: 'Japanese', short: 'JA', flag: 'jp', flagSrc: '/picture/flags/jp.svg', announcement: '表示言語を日本語に変更しました。' },
    { code: 'ko', locale: 'ko-KR', nativeName: '한국어', name: 'Korean', short: 'KO', flag: 'kr', flagSrc: '/picture/flags/kr.svg', announcement: '표시 언어가 한국어로 변경되었습니다.' },
    { code: 'fr', locale: 'fr-FR', nativeName: 'Français', name: 'French', short: 'FR', flag: 'fr', flagSrc: '/picture/flags/fr.svg', announcement: 'La langue d’affichage est maintenant le français.' }
]);
export function validLanguage(value) {
    return languages.some(language => language.code === value);
}
export function languageInfo(code) {
    return languages.find(language => language.code === code) || languages[0];
}
