import { all, one, run } from '../../database/connection.mjs';
import { fail } from '../../http/response.mjs';
import { safeText } from '../../shared/validation.mjs';
import { availableCar, validDates } from '../bookings/availability.mjs';
export function airportOptions(carId) {
    return all(`SELECT a.*,ca.fee FROM car_airports ca JOIN airports a ON a.id=ca.airport_id
        WHERE ca.car_id=? AND a.enabled=1 ORDER BY a.sort_order`,carId);
}
export function airportCatalog(start, end) {
    if (!!start !== !!end) fail(400,'Cần chọn cả thời gian nhận và trả xe');
    const dates = start && end ? validDates(start,end) : null;
    return all('SELECT * FROM airports WHERE enabled=1 ORDER BY sort_order').map(airport => {
        let cars = all(`SELECT c.*,ca.fee AS airport_fee FROM car_airports ca JOIN cars c ON c.id=ca.car_id
            WHERE ca.airport_id=? AND c.status='APPROVED' AND c.insurance_expiry>=date('now') AND c.inspection_expiry>=date('now')`,airport.id);
        if (dates) cars=cars.filter(c=>availableCar(c,dates.startAt,dates.endAt));
        return {...airport, carCount:cars.length, minFee:cars.length?Math.min(...cars.map(c=>c.airport_fee)):null};
    });
}
export function resolveDelivery(car, data) {
    const method=data.deliveryMethod || 'PICKUP';
    if (!['PICKUP','DELIVERY','AIRPORT'].includes(method)) fail(400,'Hình thức nhận xe không hợp lệ');
    if (method!=='AIRPORT') return {method,fee:method==='DELIVERY'?car.delivery_fee:0,airport:null,flightNumber:'',arrivalAt:null};
    const id=safeText(data.airportId,32);
    const airport=airportOptions(car.id).find(a=>a.id===id);
    if(!airport) fail(400,'Xe chưa hỗ trợ giao tại sân bay được chọn');
    const flightNumber=safeText(data.flightNumber,12).toUpperCase();
    if (flightNumber && !/^[A-Z0-9]{2,3}\s?\d{1,4}[A-Z]?$/.test(flightNumber)) fail(400,'Mã chuyến bay không hợp lệ (ví dụ VN123)');
    let arrivalAt=null;
    if(data.arrivalAt) {
        const date=new Date(data.arrivalAt);
        if(!Number.isFinite(date.getTime())) fail(400,'Giờ hạ cánh không hợp lệ');
        arrivalAt=date.toISOString();
        if (data.startAt && Date.parse(arrivalAt)>Date.parse(data.startAt)) fail(400,'Giờ nhận xe phải từ giờ hạ cánh trở đi');
    }
    const requested=safeText(data.airportTerminal,20);
    const allowed=airport.terminal.split('/').map(t=>t.trim());
    if (requested && !allowed.includes(requested)) fail(400,'Nhà ga không hợp lệ cho điểm giao xe đã chọn');
    return {method,fee:airport.fee,airport:{...airport,terminal:requested||allowed[0]},flightNumber,arrivalAt};
}
export function saveCarAirports(car, entries) {
    if(!Array.isArray(entries)||entries.length>10) fail(400,'Danh sách sân bay không hợp lệ');
    const seen=new Set();
    const normalized=entries.map(entry=>{
        const id=String(entry.airportId||'');
        const airport=one('SELECT * FROM airports WHERE id=? AND enabled=1',id);
        const fee=Number(entry.fee);
        if(!airport||airport.city!==car.city||seen.has(id)||!Number.isSafeInteger(fee)||fee<0||fee>10000000) fail(400,'Sân bay hoặc phí giao xe không hợp lệ với thành phố của xe');
        seen.add(id);return {id,fee};
    });
    run('DELETE FROM car_airports WHERE car_id=?',car.id);
    for (const entry of normalized) run('INSERT INTO car_airports(car_id,airport_id,fee) VALUES(?,?,?)',car.id,entry.id,entry.fee);
}
