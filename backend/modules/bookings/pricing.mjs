import { validDates } from './availability.mjs';
import { DAY } from '../../config/runtime.mjs';
import { settings } from '../settings/service.mjs';
export function quote(car, startAt, endAt, delivery = false, deliveryOverride = null) {
    const { a, b } = validDates(startAt, endAt);
    const rentalDays = Math.ceil((b - a) / DAY);
    let basePrice = 0;
    for (let i = 0; i < rentalDays; i++) {
        const day = new Date(a + i * DAY).toLocaleDateString('en-US', {
            timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short'
        });
        const weekend = [
            'Sat', 'Sun'
        ].includes(day);
        basePrice += weekend && car.weekend_price ? Math.min(car.weekend_price, Math.round(car.price_day * 1.5)) : car.price_day;
    }
    const config = settings();
    const serviceFee = Math.round(basePrice * config.serviceFeePercent / 100);
    const insuranceFee = Math.round(basePrice * config.insuranceFeePercent / 100);
    const deliveryFee = deliveryOverride ?? (delivery ? car.delivery_fee : 0);
    return {
        rentalDays, basePrice, serviceFee, insuranceFee, deliveryFee, deposit: car.deposit, totalAmount: basePrice + serviceFee + insuranceFee + deliveryFee + car.deposit
    };
}
