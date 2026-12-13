import { api, post } from '../../core/api.js';
import { openDialog, closeDialog } from '../../components/modal.js';
import { toast } from '../../components/feedback.js';
import { esc } from '../../shared/format.js';
import { renderRoute } from '../../core/router.js';
export async function airportSettingsDialog(id) {
    const [{car},{airports}]=await Promise.all([api(`/api/cars/${id}`),api('/api/airports')]);
    const choices=airports.filter(a=>a.city===car.city);
    openDialog(`<div class="modal-head"><span class="preview-badge">DỊCH VỤ GIAO NHẬN</span><h2>Giao xe tại sân bay</h2><p>${esc(car.brand)} ${esc(car.model)} · ${esc(car.city)}</p></div><form data-form="airport-settings" data-id="${car.id}">${choices.map(a=>{const current=car.airports.find(x=>x.id===a.id);return `<div class="airport-setting-row"><label class="checkbox-line"><input type="checkbox" name="airport-${esc(a.id)}" ${current?'checked':''}> ${esc(a.name)}</label><label class="label" for="fee-${esc(a.id)}">Phí giao và nhận lại xe trọn gói (đ)</label><input id="fee-${esc(a.id)}" class="field" type="number" name="fee-${esc(a.id)}" min="0" max="10000000" step="1000" value="${current?.fee||0}" required></div>`}).join('')}<p class="small muted">Phí đã bao gồm giao xe và nhận lại xe tại sân bay cùng các phí đỗ xe thông thường. Đơn đã tạo giữ nguyên mức phí đã xác nhận.</p><button type="submit" class="btn btn-primary btn-full">Lưu cấu hình giao sân bay</button></form>`);
}
export async function submitAirportSettings(form) {
    const airports=[...form.querySelectorAll('input[type="checkbox"]:checked')].map(el=>({airportId:el.name.slice(8),fee:Number(form.elements['fee-'+el.name.slice(8)].value)}));
    await post(`/api/owner/cars/${form.dataset.id}/airports`,{airports});
    closeDialog();toast('Đã lưu dịch vụ giao xe sân bay');renderRoute();
}
