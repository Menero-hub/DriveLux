import { api } from '../../core/api.js';
import { esc, money } from '../../shared/format.js';
import { icon } from '../../shared/icons.js';
import { renderTemplate } from '../../core/templates.js';
import { localValue } from '../../shared/datetime.js';
export function planeIcon(size=28) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9L2 9 22 2Z"/><path d="m22 2-11 11"/></svg>`;
}
export function airportCards(airports,params=new URLSearchParams()) {
    return airports.map(a=>{
        const search=new URLSearchParams();search.set('airport',a.id);
        for(const key of ['start','end']) if(params.get(key)) search.set(key,params.get(key));
        return `<a data-link href="/cars?${esc(search.toString())}" class="airport-card" aria-label="Xem xe giao tại ${esc(a.name)}"><div class="airport-card-top"><span class="airport-mark">${planeIcon()}</span><span class="airport-code">${esc(a.code)}</span></div><h3>${esc(a.name)}</h3><p>${esc(a.city)} · ${esc(a.terminal)}</p><div class="airport-card-bottom"><span>${a.carCount} xe${params.get('start')?' còn trống':' hỗ trợ'}</span>${icon('arrow',16)}</div>${a.minFee!==null?`<small>Giao nhận từ ${money(a.minFee)}</small>`:'<small>Chưa có xe hỗ trợ tại đây</small>'}</a>`;
    }).join('');
}
export async function airportSection() {
    const {airports}=await api('/api/airports');
    return renderTemplate('pages/airports/home-section',{cards:airportCards(airports),left:icon('left',18),right:icon('arrow',18)});
}
export async function airportsPage() {
    const params=new URLSearchParams(location.search);
    const {airports}=await api('/api/airports?'+params.toString());
    return renderTemplate('pages/airports/airports-page',{cards:airportCards(airports,params),start:esc(localValue(params.get('start'))),end:esc(localValue(params.get('end'))),plane:planeIcon(32)});
}
export function scrollAirports(direction) {
    const track=document.querySelector('[data-airport-track]');
    if(track) track.scrollBy({left:direction*Math.max(260,track.clientWidth*.7),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
}
