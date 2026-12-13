import { vnISO } from '../../shared/datetime.js';
import { navigate } from '../../core/navigation.js';
export async function submitHomeSearch(form, data, type) {
    const start = vnISO(`${data.pickupDate}T${data.pickupTime}`), end = vnISO(`${data.returnDate}T${data.returnTime}`);
    if (Date.parse(end) - Date.parse(start) < 4 * 3600000)
        throw new Error('Thời gian thuê phải ít nhất 4 giờ');
    const p = new URLSearchParams({
        start, end
    });
    if (data.city)
        p.set('city', data.city);
    navigate('/cars?' + p.toString());
}
export async function submitFilters(form, data, type) {
    const p = new URLSearchParams();
    for (const [key, val] of Object.entries(data)) {
        if (val) {
            p.set(key, [
                'start', 'end'
            ].includes(key) ? vnISO(val) : val);
        }
    }
    if ((p.has('start') && !p.has('end')) || (p.has('end') && !p.has('start')))
        throw new Error('Cần nhập cả thời gian nhận và trả xe');
    navigate('/cars?' + p.toString());
}

export async function submitAirportSearch(form,data) {
    const start=vnISO(data.start),end=vnISO(data.end);
    if(Date.parse(end)-Date.parse(start)<4*3600000) throw new Error('Thời gian thuê phải ít nhất 4 giờ');
    navigate('/airports?'+new URLSearchParams({start,end}).toString());
}
