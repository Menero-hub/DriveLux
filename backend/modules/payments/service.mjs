import { randomBytes } from 'node:crypto';
export function calculateRefund(b) {
    if (!b.paid_at)
        return {
            refund: 0, percent: 0, deposit: b.deposit
        };
    const hours = (Date.parse(b.start_at) - Date.now()) / 3600000;
    let percent = hours > 72 ? 1 : hours >= 24 ? 0.5 : 0;
    if (Date.now() - Date.parse(b.paid_at) <= 3600000 && hours >= 1)
        percent = 1;
    const nonDeposit = b.base_price + b.service_fee + b.insurance_fee + b.delivery_fee;
    return {
        refund: Math.round(nonDeposit * percent) + b.deposit, percent: percent * 100, deposit: b.deposit
    };
}
export const paymentReference = prefix => `${prefix}-${randomBytes(8).toString('hex')}`;
