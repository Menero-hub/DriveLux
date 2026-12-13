import { esc, money } from '../../shared/format.js';
import { state } from '../../core/state.js';
export function airportFields(car,method,airportId,previous) {
    const airport=car.airports.find(a=>a.id===airportId)||car.airports[0];
    const enabled=method==='AIRPORT';
    return `<div class="airport-booking-fields" data-airport-fields ${enabled?'':'hidden'}><div class="field-group"><label class="label" for="booking-airport">Sân bay giao và nhận lại xe</label><select name="airportId" id="booking-airport" class="field" ${enabled?'required':'disabled'}>${car.airports.map(a=>`<option value="${esc(a.id)}" ${a.id===airport?.id?'selected':''}>${esc(a.name)} · ${money(a.fee)}</option>`).join('')}</select></div><div class="field-group"><label class="label" for="booking-terminal">Nhà ga</label><select id="booking-terminal" name="airportTerminal" class="field" ${enabled?'required':'disabled'}>${(airport?.terminal||'').split('/').filter(Boolean).map(t=>`<option ${t.trim()===previous?.airport_terminal?'selected':''}>${esc(t.trim())}</option>`).join('')}</select></div><div class="field-group"><label class="label" for="booking-flight">Mã chuyến bay <span class="muted">(không bắt buộc)</span></label><input id="booking-flight" class="field" name="flightNumber" maxlength="12" placeholder="Ví dụ: VN123" value="${esc(previous?.flight_number||'')}" ${enabled?'':'disabled'}></div><div class="field-group"><label class="label" for="booking-arrival">Giờ hạ cánh <span class="muted">(không bắt buộc)</span></label><input id="booking-arrival" class="field" name="arrivalAt" type="datetime-local" ${enabled?'':'disabled'}></div><p class="small" data-airport-hint>${esc(airport?.meeting_point||'')}</p><p class="small muted">Phí trọn gói gồm giao xe và nhận lại xe tại cùng sân bay, kèm phí đỗ xe thông thường. Giờ nhận xe cần sau giờ hạ cánh.</p></div>`;
}
export function syncAirportFields(form) {
    const enabled=form.elements.deliveryMethod.value==='AIRPORT',box=form.querySelector('[data-airport-fields]');
    if(!box)return;
    box.hidden=!enabled;
    box.querySelectorAll('input,select').forEach(el=>{el.disabled=!enabled;el.required=enabled&&['airportId','airportTerminal'].includes(el.name);});
    const airport=state.detailCar?.airports.find(a=>a.id===form.elements.airportId.value);
    if(airport) {
        const terminal=form.elements.airportTerminal,current=terminal.value;
        terminal.innerHTML=airport.terminal.split('/').map(t=>`<option ${t.trim()===current?'selected':''}>${esc(t.trim())}</option>`).join('');
        box.querySelector('[data-airport-hint]').textContent=airport.meeting_point;
    }
}
