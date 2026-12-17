import { renderTemplate } from '../../core/templates.js';
import { icon } from '../../shared/icons.js';
import { esc, imageCar, money } from '../../shared/format.js';
import { state } from '../../core/state.js';
import { localValue, vnISO } from '../../shared/datetime.js';
import { link } from '../../components/navigation.js';
import { api } from '../../core/api.js';
import { carCard } from '../../components/vehicle-card.js';
import { emptyState, toast } from '../../components/feedback.js';

const FUELS = ['Xăng', 'Điện', 'Dầu', 'Hybrid'];
let catalogCars = [];
let airportsCache = [];
let liveSeq = 0;

export function normSearch(value) {
    return String(value || '')
        .toLowerCase()
        .replace(/đ/g, 'd')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function carMatchesText(car, raw) {
    const qNorm = normSearch(raw);
    if (!qNorm) return true;
    const tokens = qNorm.split(/\s+/).filter(Boolean);
    const qCompact = tokens.join('');
    const fuelExtra = car.fuel === 'Điện' ? 'xe dien ev electric' : '';
    const hay = normSearch(`${car.brand} ${car.model} ${car.category} ${car.city} ${car.location} ${car.fuel} ${fuelExtra} ${car.seats} cho`);
    const compact = hay.replace(/\s+/g, '');
    return compact.includes(qCompact) || tokens.every(t => hay.includes(t) || compact.includes(t));
}

export function renderQuickChips(params) {
    const activeCat = params.get('category') || '';
    const activeFuel = params.get('fuel') || '';
    const activeQ = params.get('q') || '';
    const hasAny = activeCat || activeFuel || activeQ || params.get('city') || params.get('seats') || params.get('transmission') || params.get('maxPrice') || params.get('airport');

    const catChips = [
        { label: 'Tất cả xe', type: 'reset', active: !hasAny },
        ...(state.meta?.categories || ['SUV', 'Sedan', '7 chỗ', 'Hạng sang', 'Xe điện']).map(cat => ({
            label: cat,
            type: 'category',
            value: cat,
            active: activeCat === cat
        }))
    ];

    const brands = [...new Set(catalogCars.map(c => c.brand).filter(Boolean))].slice(0, 8);
    const brandChips = brands.map(brand => ({
        label: brand,
        type: 'q',
        value: brand,
        active: normSearch(activeQ) === normSearch(brand)
    }));

    return `
      <div class="quick-chip-group">
        <span class="quick-chip-label">Chọn nhanh:</span>
        ${catChips.map(ch => `<button type="button" class="quick-chip ${ch.active ? 'active' : ''}" data-action="quick-filter" data-filter-type="${esc(ch.type)}" data-filter-value="${esc(ch.value || '')}">${esc(ch.label)}</button>`).join('')}
      </div>
      ${brandChips.length ? `<div class="quick-chip-group"><span class="quick-chip-label">Hãng xe:</span>${brandChips.map(ch => `<button type="button" class="quick-chip quick-chip-brand ${ch.active ? 'active' : ''}" data-action="quick-filter" data-filter-type="q" data-filter-value="${esc(ch.value)}">${esc(ch.label)}</button>`).join('')}</div>` : ''}
    `;
}

export function listingFilters(params, airports = []) {
    const get = k => params.get(k) || '';
    return renderTemplate("pages/vehicles/listing/listing-filters", {
        "airportOptions": airports.map(a => `<option value="${esc(a.id)}" ${get('airport') === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join(''),
        "iconFilter": (icon('filter', 18)),
        "escContent": (esc(get('q'))),
        "content03": (state.meta.cities.map(c => `<option ${get('city') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')),
        "content04": (state.meta.categories.map(c => `<option ${get('category') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')),
        "fuelOptions": FUELS.map(f => `<option value="${esc(f)}" ${get('fuel') === f ? 'selected' : ''}>${esc(f)}</option>`).join(''),
        "content05": ([4, 5, 7].map(n => `<option value="${n}" ${get('seats') === String(n) ? 'selected' : ''}>${n} chỗ trở lên</option>`).join('')),
        "content06": (get('transmission') === 'Tự động' ? 'selected' : ''),
        "content07": (get('transmission') === 'Số sàn' ? 'selected' : ''),
        "content08": ([1000000, 1500000, 2000000, 3000000].map(n => `<option value="${n}" ${get('maxPrice') === String(n) ? 'selected' : ''}>${money(n)}</option>`).join('')),
        "escContent9": (esc(localValue(get('start')))),
        "escContent10": (esc(localValue(get('end')))),
        "iconSearch": (icon('search', 16)),
        "linkContent": (link('/cars', 'Xóa tất cả bộ lọc', 'btn btn-ghost btn-full'))
    });
}

function renderResultsZoneMarkup(result, params, airports) {
    const selectedAirport = airports.find(a => a.id === params.get('airport'));
    const airportNotice = selectedAirport ? `<div class="availability-note airport-list-notice">${icon('pin', 18)} Giao và nhận xe tại ${esc(selectedAirport.name)} · ${esc(selectedAirport.terminal)}</div>` : '';
    const cardsHtml = result.cars.length
        ? `<div class="car-grid">${result.cars.map(car => carCard(car, params)).join('')}</div>`
        : emptyState('Chưa có xe phù hợp', 'Thử chọn gợi ý khác hoặc bấm "Xóa tất cả bộ lọc" để xem toàn bộ danh sách xe.', 'Xem tất cả xe', '/cars');
    const pagesHtml = result.pages > 1
        ? `<div class="portal-tabs" style="margin-top:25px">${Array.from({ length: result.pages }, (_, i) => {
            const p = new URLSearchParams(params);
            p.set('page', String(i + 1));
            return link('/cars?' + p.toString(), String(i + 1), `tab-btn ${result.page === i + 1 ? 'active' : ''}`);
        }).join('')}</div>`
        : '';

    return `
      ${airportNotice}
      <div class="listing-top">
        <div>
          <h2>Danh sách xe hiện có</h2>
          <p>Hiển thị ${result.cars.length} trên tổng số ${result.total} xe phù hợp</p>
        </div>
        <select class="field" name="sort" data-sort aria-label="Sắp xếp">
          <option value="newest" ${params.get('sort') === 'newest' ? 'selected' : ''}>Mới nhất</option>
          <option value="priceAsc" ${params.get('sort') === 'priceAsc' ? 'selected' : ''}>Giá: thấp đến cao</option>
          <option value="priceDesc" ${params.get('sort') === 'priceDesc' ? 'selected' : ''}>Giá: cao đến thấp</option>
          <option value="popular" ${params.get('sort') === 'popular' ? 'selected' : ''}>Phổ biến</option>
        </select>
      </div>
      ${cardsHtml}
      ${pagesHtml}
    `;
}

export function updateSearchSuggestions(rawQuery = '') {
    const box = document.getElementById('search-suggest-box');
    if (!box) return;
    const trimmed = String(rawQuery || '').trim();
    const matchedCars = (trimmed ? catalogCars.filter(c => carMatchesText(c, trimmed)) : catalogCars).slice(0, 6);
    const quickKeywords = ['Mazda CX-5', 'VinFast VF 8', 'Mercedes-Benz C 200', 'Toyota Corolla Cross', 'Hyundai Santa Fe', 'Kia Carnival', 'Honda Civic', 'BMW 320i'];
    const filteredKeywords = trimmed
        ? quickKeywords.filter(k => normSearch(k).includes(normSearch(trimmed)) || normSearch(k).replace(/\s+/g, '').includes(normSearch(trimmed).replace(/\s+/g, '')))
        : quickKeywords.slice(0, 6);

    if (!matchedCars.length && !filteredKeywords.length) {
        box.innerHTML = `<div class="suggest-empty">Không có gợi ý khớp "${esc(trimmed)}" — thử gõ tên hãng (Toyota, Mazda, VinFast, BMW...)</div>`;
        box.hidden = false;
        return;
    }

    let html = '';
    if (filteredKeywords.length && !trimmed) {
        html += `<div class="suggest-section"><div class="suggest-title">Từ khóa phổ biến</div><div class="suggest-pills">${filteredKeywords.map(k => `<button type="button" class="suggest-pill" data-action="pick-suggestion" data-q="${esc(k)}">${esc(k)}</button>`).join('')}</div></div>`;
    }
    if (matchedCars.length) {
        html += `<div class="suggest-section"><div class="suggest-title">${trimmed ? 'Xe khớp gợi ý' : 'Danh sách xe nổi bật'}</div><div class="suggest-list">${matchedCars.map(car => `
          <button type="button" class="suggest-item" data-action="pick-suggestion" data-q="${esc(car.brand + ' ' + car.model)}">
            <img src="${imageCar(car)}" alt="" class="suggest-thumb" />
            <div class="suggest-meta">
              <strong>${esc(car.brand)} ${esc(car.model)}</strong>
              <span>${esc(car.city)} · ${esc(car.category)} · ${car.seats} chỗ · ${esc(car.fuel)}</span>
            </div>
            <span class="suggest-price">${money(car.priceDay)}</span>
          </button>
        `).join('')}</div></div>`;
    }
    box.innerHTML = html;
    box.hidden = false;
}

export function hideSearchSuggestions() {
    const box = document.getElementById('search-suggest-box');
    if (box) box.hidden = true;
}

export function buildParamsFromFilterForm(form) {
    const p = new URLSearchParams();
    if (!form) return p;
    const data = Object.fromEntries(new FormData(form).entries());
    const hasBothDates = Boolean(data.start && data.end);
    for (const [key, val] of Object.entries(data)) {
        const trimmed = String(val || '').trim();
        if (!trimmed) continue;
        if (key === 'start' || key === 'end') {
            if (hasBothDates) p.set(key, vnISO(trimmed));
        } else {
            p.set(key, trimmed);
        }
    }
    const sortEl = document.querySelector('[data-sort]');
    if (sortEl && sortEl.value) p.set('sort', sortEl.value);
    return p;
}

export async function refreshListingLive(form, { pushHistory = false } = {}) {
    const zone = document.getElementById('listing-results-zone');
    if (!zone || !form) return;
    const params = buildParamsFromFilterForm(form);
    if (params.has('start') && params.has('end') && Date.parse(params.get('end')) - Date.parse(params.get('start')) < 4 * 3600000) {
        toast('Thời gian thuê phải ít nhất 4 giờ', true);
        return;
    }
    const qs = params.toString();
    const nextPath = '/cars' + (qs ? '?' + qs : '');
    const targetUrl = globalThis.__withBase ? globalThis.__withBase(nextPath) : nextPath;
    if (location.pathname + location.search !== targetUrl) {
        if (pushHistory) history.pushState(null, '', targetUrl);
        else history.replaceState(null, '', targetUrl);
    }

    const seq = ++liveSeq;
    try {
        const result = await api('/api/cars' + (qs ? '?' + qs : ''));
        if (seq !== liveSeq) return;
        zone.innerHTML = renderResultsZoneMarkup(result, params, airportsCache);
        const chipsBar = document.getElementById('listing-quick-chips');
        if (chipsBar) chipsBar.innerHTML = renderQuickChips(params);
    } catch (e) {
        if (seq === liveSeq) toast(e.message, true);
    }
}

export async function listingPage() {
    const params = new URLSearchParams(location.search), query = params.toString();
    const [result, { airports }, fullCatalog] = await Promise.all([
        api('/api/cars' + (query ? '?' + query : '')),
        api('/api/airports'),
        api('/api/cars?limit=48')
    ]);
    airportsCache = airports;
    catalogCars = fullCatalog.cars || [];
    const selectedAirport = airports.find(a => a.id === params.get('airport'));
    return renderTemplate("pages/vehicles/listing/listing-page", {
        "quickChips": renderQuickChips(params),
        "airportNotice": selectedAirport ? `<div class="availability-note airport-list-notice">${icon('pin', 18)} Giao và nhận xe tại ${esc(selectedAirport.name)} · ${esc(selectedAirport.terminal)}</div>` : '',
        "linkContent": (link('/', 'Trang chủ')),
        "iconArrow": (icon('arrow', 13)),
        "listingFiltersContent": (listingFilters(params, airports)),
        "itemLength": (result.cars.length),
        "resultTotal": (result.total),
        "content06": (params.get('sort') === 'newest' ? 'selected' : ''),
        "content07": (params.get('sort') === 'priceAsc' ? 'selected' : ''),
        "content08": (params.get('sort') === 'priceDesc' ? 'selected' : ''),
        "content09": (params.get('sort') === 'popular' ? 'selected' : ''),
        "content10": (result.cars.length ? `<div class="car-grid">${result.cars.map(car => carCard(car, params)).join('')}</div>` : emptyState('Chưa có xe phù hợp', 'Thử chọn gợi ý khác hoặc bấm "Xóa tất cả bộ lọc" để xem toàn bộ danh sách xe.', 'Xem tất cả xe', '/cars')),
        "content11": (result.pages > 1 ? `<div class="portal-tabs" style="margin-top:25px">${Array.from({
            length: result.pages
        }, (_, i) => { const p = new URLSearchParams(params); p.set('page', String(i + 1)); return link('/cars?' + p.toString(), String(i + 1), `tab-btn ${result.page === i + 1 ? 'active' : ''}`); }).join('')}</div>` : '')
    });
}
