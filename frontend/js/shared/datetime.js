export const DAY = 86400000;
export function dateTime(v, options = { dateStyle: 'medium', timeStyle: 'short' }) {
    if (!v) return '—';
    const date = new Date(v);
    if (!Number.isFinite(date.getTime())) return '—';
    const output = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', ...options }).format(date);
    return `<time datetime="${date.toISOString()}" data-localized-time data-time-options='${JSON.stringify(options)}'>${output}</time>`;
}
export function parts(date) {
    return Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).filter(p => p.type !== 'literal').map(p => [
        p.type, p.value
    ]));
}
export function localValue(iso) {
    if (!iso)
        return '';
    const p = parts(new Date(iso));
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
export function nextDate(days) { const d = new Date(Date.now() + days * DAY); const p = parts(d); return `${p.year}-${p.month}-${p.day}`; }
export function vnISO(value) {
    if (!value)
        return '';
    return new Date(value.length === 10 ? `${value}T09:00:00+07:00` : `${value}:00+07:00`).toISOString();
}
export function defaultStart() { return `${nextDate(1)}T09:00`; }
export function defaultEnd() { return `${nextDate(3)}T09:00`; }
