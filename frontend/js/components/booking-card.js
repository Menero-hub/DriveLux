import { paymentStatusLabel } from '../pages/payments/labels.js';
import { esc, imageCar, money } from '../shared/format.js';
import { dateTime } from '../shared/datetime.js';
import { icon } from '../shared/icons.js';
import { statusBadge } from '../shared/status.js';
import { link } from './navigation.js';
import { state } from '../core/state.js';
export function bookingCar(b) { return `${esc(b.car.brand)} ${esc(b.car.model)}`; }
export function bookingCard(b) {
    return `<div class="booking-card"><img src="${imageCar(b.car)}" alt="${bookingCar(b)}" /><div><span class="small muted">${esc(b.reference)} · ${dateTime(b.created_at + 'Z', {
        dateStyle: 'short'
    })}</span><h3>${bookingCar(b)}</h3><p>${icon('calendar', 12)} ${dateTime(b.start_at)} → ${dateTime(b.end_at)}</p><div style="margin-top:9px">${statusBadge(b.status)} &nbsp; <strong>${money(b.total_amount)}</strong></div><div class="booking-payment-note">${paymentStatusLabel(b.paymentSummary?.status || (b.paid_at ? 'PAID' : 'UNPAID'))}</div></div><div class="booking-card-actions">${link(`/bookings/${b.id}`, `Xem chi tiết ${icon('arrow', 15)}`, 'btn btn-outline btn-small')}${state.user?.role === 'RENTER' && state.user.id === b.renter_id && b.status === 'CANCELLED' ? link(`/cars/${b.car.id}?rebook=${b.id}`, `${icon('refresh', 15)} Đặt lại xe`, 'btn btn-primary btn-small') : ''}</div></div>`;
}
export function timelineStatus(status) {
    const names = [
        'Yêu cầu', 'Phương thức thanh toán', 'Xác nhận', 'Nhận xe', 'Trả xe'
    ];
    let index = 0;
    if (status === 'PENDING_PAYMENT')
        index = 1;
    if (status === 'CONFIRMED')
        index = 2;
    if (status === 'ACTIVE')
        index = 3;
    if (status === 'RETURN_PENDING')
        index = 4;
    if (status === 'COMPLETED')
        index = 5;
    return `<div class="timeline">${names.map((name, i) => `<div class="timeline-node ${i <= index ? 'done' : ''}"><div class="dot"></div>${name}</div>`).join('')}</div>`;
}
