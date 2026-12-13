import { api } from '../../core/api.js';
import { esc } from '../../shared/format.js';
import { getLanguage, getLocale, subscribeLanguage } from '../../i18n/state.js';
const codes = ['VND','USD','EUR','GBP','CNY','JPY','KRW','SGD','THB','AUD','CAD'];
const storageKey = 'drivelux.displayCurrency';
let preference;
try { preference = localStorage.getItem(storageKey); } catch {}
const defaultCode = () => codes.includes(preference) ? preference : ({vi:'VND',en:'USD','zh-CN':'CNY',ja:'JPY',ko:'KRW',fr:'EUR'}[getLanguage()] || 'USD');
const label = code => {
    try { return `${code} — ${new Intl.DisplayNames([getLocale()], {type:'currency'}).of(code)}`; } catch { return code; }
};
export function currencyBox(id) {
    const selected = defaultCode();
    return `<section class="currency-box" data-currency-box data-booking-id="${Number(id)}"><label class="label">Quy đổi tham khảo<select class="field currency-select" aria-label="Đơn vị tiền tệ">${codes.map(code => `<option value="${code}" ${selected === code ? 'selected' : ''} translate="no">${esc(label(code))}</option>`).join('')}</select></label><div data-conversion-output aria-live="polite"></div><p class="currency-footnote">Giá quy đổi chỉ để tham khảo. Thanh toán và hoàn tiền bằng VND.</p></section>`;
}
function showResult(box, result) {
    if (!result.available) {
        box.querySelector('[data-conversion-output]').innerHTML = '<p class="currency-error">Chưa lấy được tỷ giá. Vui lòng sử dụng giá VND.</p>';
        return;
    }
    const format = amount => new Intl.NumberFormat(getLocale(), {style:'currency', currency:result.currency, currencyDisplay:'code', maximumFractionDigits:['VND','JPY','KRW'].includes(result.currency) ? 0 : 2}).format(amount);
    box.querySelector('[data-conversion-output]').innerHTML = `<div class="currency-total"><span>Tổng quy đổi</span><strong translate="no">${result.currency === 'VND' ? '' : '≈ '}${esc(format(result.amounts.total))}</strong></div><div class="currency-deposit"><span>Trong đó tiền cọc</span><span translate="no">${esc(format(result.amounts.deposit))}</span></div>${result.asOf ? `<p class="currency-date"><span>Tỷ giá cập nhật</span>: <time translate="no">${esc(new Intl.DateTimeFormat(getLocale(), {dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(result.asOf)))}</time></p><a class="currency-source" href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" translate="no">Rates By Exchange Rate API ↗</a>` : ''}${result.stale ? '<p class="currency-error">Đang dùng tỷ giá lưu gần nhất do chưa cập nhật được.</p>' : ''}`;
}
async function refreshBox(box) {
    const currency = box.querySelector('select').value;
    const token = String(Date.now()) + Math.random();
    box.dataset.requestToken = token;
    box.querySelector('[data-conversion-output]').innerHTML = '<span class="muted small">Đang quy đổi...</span>';
    try {
        const result = await api(`/api/bookings/${box.dataset.bookingId}/conversion?currency=${encodeURIComponent(currency)}`);
        if (!box.isConnected || box.dataset.requestToken !== token) return;
        box.conversion = result;
        showResult(box,result);
    } catch {
        if (box.isConnected && box.dataset.requestToken === token) showResult(box,{available:false});
    }
}
export function mountCurrencyBoxes(root = document) {
    root.querySelectorAll('[data-currency-box]').forEach(box => { if (!box.dataset.mounted) { box.dataset.mounted = 'true'; refreshBox(box); } });
}
export function bindCurrency() {
    document.addEventListener('change', event => {
        if (!event.target.matches('.currency-select')) return;
        preference = event.target.value;
        try { localStorage.setItem(storageKey,preference); } catch {}
        document.querySelectorAll('[data-currency-box]').forEach(box => { box.querySelector('select').value = preference; refreshBox(box); });
    });
    subscribeLanguage(() => document.querySelectorAll('[data-currency-box]').forEach(box => {
        const select = box.querySelector('select');
        for (const option of select.options) option.textContent = label(option.value);
        if (!codes.includes(preference)) { select.value = defaultCode(); refreshBox(box); }
        else if (box.conversion) showResult(box,box.conversion);
    }));
}
