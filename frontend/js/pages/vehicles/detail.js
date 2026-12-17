import { airportFields, syncAirportFields } from './airport-fields.js';
import { renderTemplate } from '../../core/templates.js';
import { esc, money } from '../../shared/format.js';
import { icon } from '../../shared/icons.js';
import { api } from '../../core/api.js';
import { state } from '../../core/state.js';
import { defaultEnd, defaultStart, localValue, vnISO } from '../../shared/datetime.js';
import { link } from '../../components/navigation.js';
import { vehicleGallery } from '../../components/gallery.js';
import { roleHome } from '../../core/navigation.js';
export function quoteMarkup(price, available) {
    return renderTemplate("pages/vehicles/detail/quote-markup", {
        "priceRentalDays": (price.rentalDays), "moneyContent": (money(price.basePrice)), "moneyContent3": (money(price.serviceFee)), "moneyContent4": (money(price.insuranceFee)), "content05": (price.deliveryFee || price.deliveryMethod === 'AIRPORT' ? `<div class="price-line"><span>${price.deliveryMethod === 'AIRPORT' ? 'Giao nhận tại sân bay' : 'Giao xe tận nơi'}</span><strong>${money(price.deliveryFee)}</strong></div>` : ''), "moneyContent6": (money(price.deposit)), "moneyContent7": (money(price.totalAmount)), "content08": (available ? '' : 'bad'), "iconContent": (icon(available ? 'circleCheck' : 'info', 17)), "content10": (available ? 'Xe đang trống trong khoảng thời gian được chọn.' : 'Xe đã có lịch hoặc giấy tờ không hợp lệ trong khoảng này.')
    });
}
export async function detailPage(id) {
    const { car } = await api(`/api/cars/${id}`);
    state.detailQuote = null;
    state.detailCar = car;
    const qs = new URLSearchParams(location.search), rebookId = Number(qs.get('rebook'));
    let previous = null;
    if (rebookId) {
        if (state.user?.role !== 'RENTER')
            throw new Error('Chỉ người thuê có thể đặt lại xe');
        const { booking: b } = await api(`/api/bookings/${rebookId}`);
        if (b.status !== 'CANCELLED' || b.renter_id !== state.user.id || b.car.id !== car.id)
            throw new Error('Không tìm thấy chuyến đã huỷ phù hợp');
        previous = b;
    }
    const canBook = !state.user || state.user.role === 'RENTER';
    const previousDatesValid = previous && Date.parse(previous.start_at) > Date.now() + 60000;
    const start = previousDatesValid ? localValue(previous.start_at) : (qs.get('start') ? localValue(qs.get('start')) : defaultStart());
    const end = previousDatesValid ? localValue(previous.end_at) : (qs.get('end') ? localValue(qs.get('end')) : defaultEnd());
    const delivery = previous?.delivery_method || (qs.get('airport') ? 'AIRPORT' : 'PICKUP');
    const selectedAirport = previous?.airport_id || qs.get('airport') || car.airports[0]?.id || '';
    if(delivery==='AIRPORT'&&!car.airports.some(a=>a.id===selectedAirport)) throw new Error('Xe không còn hỗ trợ sân bay đã chọn. Hãy chọn xe hoặc điểm nhận khác.');
    return renderTemplate("pages/vehicles/detail/detail-page", {
        "linkContent": (link('/cars', ` ${icon('left', 16)} Khám phá xe`)), "iconArrow": (icon('arrow', 12)), "escContent": (esc(car.brand)), "escContent4": (esc(car.model)), "vehicleGalleryContent": (vehicleGallery(car)), "escContent6": (esc(car.category)), "carYear": (car.year), "escContent8": (esc(car.brand)), "escContent9": (esc(car.model)), "iconPin": (icon('pin', 16)), "escContent11": (esc(car.location)), "escContent12": (esc(car.ownerName)), "content13": (`<div class="detail-head-actions">${canBook ? `<button class="btn btn-outline btn-small" data-action="favorite" data-id="${car.id}">${icon('heart', 16)} ${car.isFavorite ? 'Đã lưu' : 'Yêu thích'}</button>` : ''}<button class="btn btn-outline btn-small" data-action="share-page" data-path="/cars/${car.id}" data-title="${esc(car.brand + ' ' + car.model)}">Chia sẻ · QR</button></div>`), "iconUsers": (icon('users', 23)), "carSeats": (car.seats), "iconGearbox": (icon('gearbox', 23)), "escContent17": (esc(car.transmission)), "iconFuel": (icon('fuel', 23)), "escContent19": (esc(car.fuel)), "iconCalendar": (icon('calendar', 23)), "carYear21": (car.year), "escContent22": (esc(car.description || 'Chiếc xe phù hợp cho những hành trình đáng nhớ.')), "content23": (car.features.length ? car.features.map(f => `<span>${icon('circleCheck', 16)} ${esc(f)}</span>`).join('') : '<span>Thông tin đang cập nhật</span>'), "iconCheck": (icon('check', 16)), "iconCheck25": (icon('check', 16)), "iconCheck26": (icon('check', 16)), "carKmLimit": (car.kmLimit), "iconCheck28": (icon('check', 16)), "moneyContent": (money(car.excessKmFee)), "escContent30": (esc(car.ownerName.slice(0, 1))), "escContent31": (esc(car.ownerName)), "ownerCallAction": (car.ownerPhone ? `<a class="btn btn-outline btn-small" href="tel:${esc(car.ownerPhone)}">${icon('phone', 15)} Gọi hỗ trợ · Chủ xe: <span translate="no">${esc(car.ownerPhone)}</span></a>` : ''), "content32": (canBook ? `<aside class="booking-box"><span class="eyebrow">${previous ? 'ĐẶT LẠI CHIẾC XE NÀY' : 'ĐẶT XE CỦA BẠN'}</span><div style="margin:8px 0 20px"><span class="price">${money(car.priceDay)}</span><span class="muted"> / ngày</span></div>${previous ? `<div class="availability-note" style="margin-bottom:16px">Đơn ${esc(previous.reference)} đã huỷ. Xem lại lịch và giá trước khi tạo đơn mới.</div>` : ''}<form data-form="book" data-id="${car.id}" data-rebook="${previous?.id || ''}"><div class="form-grid"><div class="field-group"><label class="label">Nhận xe</label><input type="datetime-local" class="field" name="startAt" id="detail-start" required value="${start}" /></div><div class="field-group"><label class="label">Trả xe</label><input type="datetime-local" class="field" name="endAt" id="detail-end" required value="${end}" /></div></div>
 <label class="label" for="booking-delivery">Hình thức nhận xe</label><select name="deliveryMethod" id="booking-delivery" class="field"><option value="PICKUP" ${delivery === 'PICKUP' ? 'selected' : ''}>Tại điểm nhận xe</option><option value="DELIVERY" ${delivery === 'DELIVERY' ? 'selected' : ''}>Giao xe tận nơi (phí niêm yết)</option>${car.airports.length ? `<option value="AIRPORT" ${delivery === 'AIRPORT' ? 'selected' : ''}>Giao xe tại sân bay</option>` : ''}</select>${airportFields(car, delivery, selectedAirport, previous)}
 <div id="quote-result"><div class="load-line"><span class="spinner"></span> Đang tính giá...</div></div><button type="submit" id="booking-submit" class="btn btn-primary btn-full" style="margin-top:17px">${icon('calendar', 18)} ${previous ? 'Xác nhận đặt lại xe' : 'Gửi yêu cầu đặt xe'}</button><p class="muted small" style="text-align:center;margin-top:13px">Chưa bị trừ tiền khi gửi yêu cầu</p></form></aside>` : `<aside class="booking-box"><span class="eyebrow">THÔNG TIN GIÁ THUÊ</span><div style="margin:8px 0 20px"><span class="price">${money(car.priceDay)}</span><span class="muted"> / ngày</span></div><p class="muted small">Giá thuê theo ngày được niêm yết bởi chủ xe.</p><div class="divider"></div>${link(roleHome(), state.user.role === 'OWNER' ? 'Quản lý xe cho thuê' : 'Đi tới trang quản trị', 'btn btn-dark btn-full')}</aside>`)
    });
}

export async function refreshQuote() {
    const form = document.querySelector('form[data-form="book"]');
    if (!form) return;
    syncAirportFields(form);
    const box = document.getElementById('quote-result'), submit = document.getElementById('booking-submit');
    const sequence=Number(form.dataset.quoteSequence||0)+1;form.dataset.quoteSequence=String(sequence);
    const d = Object.fromEntries(new FormData(form));
    submit.disabled=true;
    try {
        const start=vnISO(d.startAt),end=vnISO(d.endAt);
        const query=new URLSearchParams({start,end,deliveryMethod:d.deliveryMethod});
        if(d.deliveryMethod==='AIRPORT') {
            query.set('airportId',d.airportId||'');query.set('airportTerminal',d.airportTerminal||'');
            if(d.flightNumber)query.set('flightNumber',d.flightNumber);
            if(d.arrivalAt)query.set('arrivalAt',vnISO(d.arrivalAt));
        }
        const q=await api(`/api/cars/${form.dataset.id}/quote?`+query.toString());
        if(!form.isConnected||Number(form.dataset.quoteSequence)!==sequence)return;
        state.detailQuote=q;
        box.innerHTML=quoteMarkup(q.price,q.available);
        submit.disabled=!q.available;
    } catch(e) {
        if(!form.isConnected||Number(form.dataset.quoteSequence)!==sequence)return;
        state.detailQuote=null;
        box.innerHTML=`<div class="error-note">${esc(e.message)}</div>`;
        submit.disabled=true;
    }
}
