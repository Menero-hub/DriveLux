import { one, run } from '../../database/connection.mjs';
import { createRateProvider, convertBooking, supportedCurrencies } from './provider.mjs';
import { fail } from '../../http/response.mjs';
const provider = createRateProvider({
    load: () => { const row = one("SELECT payload FROM exchange_rate_cache WHERE base='VND'"); return row ? JSON.parse(row.payload) : null; },
    save: payload => run("INSERT INTO exchange_rate_cache(base,payload) VALUES('VND',?) ON CONFLICT(base) DO UPDATE SET payload=excluded.payload", JSON.stringify(payload))
});
export async function bookingConversion(booking, currency) {
    if (!supportedCurrencies.includes(currency)) fail(400, 'Ngoại tệ không được hỗ trợ');
    return convertBooking(booking, currency, provider);
}
