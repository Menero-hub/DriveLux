import { renderTemplate } from '../../core/templates.js';
import { icon } from '../../shared/icons.js';
import { esc, money } from '../../shared/format.js';
import { state } from '../../core/state.js';
import { localValue } from '../../shared/datetime.js';
import { link } from '../../components/navigation.js';
import { api } from '../../core/api.js';
import { carCard } from '../../components/vehicle-card.js';
import { emptyState } from '../../components/feedback.js';
export function listingFilters(params, airports = []) {
    const get = k => params.get(k) || '';
    return renderTemplate("pages/vehicles/listing/listing-filters", {
        "airportOptions": airports.map(a=>`<option value="${esc(a.id)}" ${get('airport')===a.id?'selected':''}>${esc(a.name)}</option>`).join(''),
        "iconFilter": (icon('filter', 18)), "escContent": (esc(get('q'))), "content03": (state.meta.cities.map(c => `<option ${get('city') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')), "content04": (state.meta.categories.map(c => `<option ${get('category') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')), "content05": ([
            4, 5, 7
        ].map(n => `<option value="${n}" ${get('seats') === String(n) ? 'selected' : ''}>${n} chỗ trở lên</option>`).join('')), "content06": (get('transmission') === 'Tự động' ? 'selected' : ''), "content07": (get('transmission') === 'Số sàn' ? 'selected' : ''), "content08": ([
            1000000, 1500000, 2000000, 3000000
        ].map(n => `<option value="${n}" ${get('maxPrice') === String(n) ? 'selected' : ''}>${money(n)}</option>`).join('')), "escContent9": (esc(localValue(get('start')))), "escContent10": (esc(localValue(get('end')))), "iconSearch": (icon('search', 16)),
        "linkContent": (link('/cars', 'Xóa tất cả bộ lọc', 'btn btn-ghost btn-full'))
    });
}
export async function listingPage() {
    const params = new URLSearchParams(location.search), query = params.toString();
    const [result,{airports}]=await Promise.all([api('/api/cars' + (query ? '?' + query : '')),api('/api/airports')]);
    const selectedAirport=airports.find(a=>a.id===params.get('airport'));
    return renderTemplate("pages/vehicles/listing/listing-page", {
        "airportNotice": selectedAirport ? `<div class="availability-note airport-list-notice">${icon('pin',18)} Giao và nhận xe tại ${esc(selectedAirport.name)} · ${esc(selectedAirport.terminal)}</div>` : '',
        "linkContent": (link('/', 'Trang chủ')), "iconArrow": (icon('arrow', 13)), "listingFiltersContent": (listingFilters(params,airports)), "itemLength": (result.cars.length), "resultTotal": (result.total), "content06": (params.get('sort') === 'newest' ? 'selected' : ''), "content07": (params.get('sort') === 'priceAsc' ? 'selected' : ''), "content08": (params.get('sort') === 'priceDesc' ? 'selected' : ''), "content09": (params.get('sort') === 'popular' ? 'selected' : ''), "content10": (result.cars.length ? `<div class="car-grid">${result.cars.map(car=>carCard(car,params)).join('')}</div>` : emptyState('Chưa có xe phù hợp', 'Thử chọn ngày khác hoặc nới rộng bộ lọc để tìm thêm xe.', 'Xem tất cả xe')), "content11": (result.pages > 1 ? `<div class="portal-tabs" style="margin-top:25px">${Array.from({
            length: result.pages
        }, (_, i) => { const p = new URLSearchParams(params); p.set('page', String(i + 1)); return link('/cars?' + p.toString(), String(i + 1), `tab-btn ${result.page === i + 1 ? 'active' : ''}`); }).join('')}</div>` : '')
    });
}
