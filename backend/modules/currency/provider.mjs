export const supportedCurrencies = ['VND', 'USD', 'EUR', 'GBP', 'CNY', 'JPY', 'KRW', 'SGD', 'THB', 'AUD', 'CAD'];
const DAY = 86400000;
export function validRatePayload(payload, now = Date.now()) {
    return payload?.result === 'success' && payload.base_code === 'VND' && payload.rates?.VND === 1 &&
        Number.isFinite(payload.time_last_update_unix) && payload.time_last_update_unix > 0 &&
        payload.time_last_update_unix * 1000 <= now + 5 * 60000 &&
        Number.isFinite(payload.time_next_update_unix) && payload.time_next_update_unix > payload.time_last_update_unix &&
        supportedCurrencies.every(code => Number.isFinite(payload.rates[code]) && payload.rates[code] > 0);
}
export function createRateProvider({load = () => null, save = () => {}, fetcher = globalThis.fetch, clock = Date.now} = {}) {
    let cached = null, pending = null, retryAt = 0;
    const acceptable = value => validRatePayload(value, clock()) && clock() - value.time_last_update_unix * 1000 <= 7 * DAY;
    async function rates() {
        if (!cached) { try { const saved = load(); if (acceptable(saved)) cached = saved; } catch {} }
        const freshUntil = cached ? Math.min(cached.time_next_update_unix * 1000, cached.time_last_update_unix * 1000 + DAY) : 0;
        if (cached && freshUntil > clock()) return {payload: cached, stale: false};
        if (!pending && clock() >= retryAt) {
            pending = (async () => {
                try {
                    const response = await fetcher('https://open.er-api.com/v6/latest/VND', {signal: AbortSignal.timeout(5000)});
                    if (!response.ok) throw new Error('Exchange rate provider unavailable');
                    const payload = await response.json();
                    if (!acceptable(payload)) throw new Error('Invalid exchange rate payload');
                    cached = payload;
                    try { save(payload); } catch {}
                } catch {} finally { retryAt = clock() + 3600000; pending = null; }
            })();
        }
        if (pending) await pending;
        if (!acceptable(cached)) return null;
        return {payload: cached, stale: clock() >= Math.min(cached.time_next_update_unix * 1000, cached.time_last_update_unix * 1000 + DAY)};
    }
    return {rates};
}
export async function convertBooking(booking, currency, provider) {
    if (!supportedCurrencies.includes(currency)) throw new RangeError('Unsupported currency');
    const amounts = {rental: booking.base_price, service: booking.service_fee, insurance: booking.insurance_fee, delivery: booking.delivery_fee, deposit: booking.deposit, total: booking.total_amount};
    if (currency === 'VND') return {available: true, currency, base: 'VND', amounts, stale: false, source: null};
    const result = await provider.rates();
    if (!result) return {available: false, currency, base: 'VND', amounts: null};
    const {payload, stale} = result;
    const digits = ['JPY', 'KRW'].includes(currency) ? 0 : 2;
    return {
        available: true, currency, base: 'VND',
        amounts: Object.fromEntries(Object.entries(amounts).map(([key, amount]) => [key, Number((amount * payload.rates[currency]).toFixed(digits))])),
        stale, asOf: new Date(payload.time_last_update_unix * 1000).toISOString(),
        source: 'ExchangeRate-API', sourceUrl: 'https://www.exchangerate-api.com', settlementCurrency: 'VND'
    };
}
