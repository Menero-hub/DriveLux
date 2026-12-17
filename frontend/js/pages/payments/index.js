import { api, post } from '../../core/api.js';
import { state, dialogRoot } from '../../core/state.js';
import { openDialog, closeDialog } from '../../components/modal.js';
import { renderTemplate } from '../../core/templates.js';
import { esc, money } from '../../shared/format.js';
import { dateTime } from '../../shared/datetime.js';
import { icon } from '../../shared/icons.js';
import { badge } from '../../shared/status.js';
import { toast } from '../../components/feedback.js';
import { renderRoute } from '../../core/router.js';
import { currencyBox, mountCurrencyBoxes } from './currency.js';
import { timingLabel, methodLabel, paymentStatusLabel } from './labels.js';
function bankMarkup(bank, reference, amount) {
    if (!bank?.configured) return '<p class="currency-error">Chưa cấu hình tài khoản nhận chuyển khoản. Vui lòng liên hệ chủ xe hoặc quản trị viên.</p>';
    const details = `<dl class="bank-details"><div><dt>Ngân hàng</dt><dd translate="no">${esc(bank.bankName)}</dd></div><div><dt>Số tài khoản</dt><dd translate="no">${esc(bank.accountNumber)}</dd></div><div><dt>Chủ tài khoản</dt><dd translate="no">${esc(bank.accountHolder)}</dd></div><div><dt>Nội dung chuyển khoản</dt><dd translate="no">${esc(reference)}</dd></div><div><dt>Số tiền cần chuyển</dt><dd>${money(amount)}</dd></div></dl>`;
    // The VietQR image belongs to one specific account; only show it when that account receives the transfer.
    if (String(bank.accountNumber) !== MB_VIETQR_ACCOUNT) return details;
    return `<div class="vietqr-box"><figure class="vietqr-code"><img src="/picture/payments/mb-vietqr.webp" width="640" height="756" alt="Mã VietQR MBBank 0710002190806 - NGUYEN TIEN DAT" /><figcaption>Quét bằng ứng dụng ngân hàng</figcaption><a class="btn btn-outline btn-small vietqr-save" href="/picture/payments/mb-vietqr.png" download="VietQR-MBBank-${esc(reference)}.png">Lưu ảnh QR</a></figure><div class="vietqr-info"><p class="vietqr-hint">Mở ứng dụng ngân hàng và quét mã QR. Sau đó nhập đúng số tiền và nội dung chuyển khoản bên dưới để hệ thống đối soát nhanh.</p>${details}</div></div>`;
}
const MB_VIETQR_ACCOUNT = '0710002190806';
export async function paymentDialog(id) {
    const {booking:b,bank} = await api(`/api/bookings/${Number(id)}/payment-options`);
    if (state.user?.role !== 'RENTER' || state.user.id !== b.renter_id) throw new Error('Chỉ người thuê của chuyến được chọn phương thức thanh toán');
    if (b.paid_at || b.payment_status === 'AWAITING_CONFIRMATION') return renderRoute();
    const defaultAtPickup = b.payment_timing === 'AT_PICKUP' || Date.now() >= Date.parse(b.start_at);
    openDialog(renderTemplate('pages/payments/checkout-dialog', {
        id:b.id, carName:esc(`${b.car.brand} ${b.car.model}`), reference:esc(b.reference),
        beforeChecked: !defaultAtPickup ? 'checked' : '', pickupChecked: defaultAtPickup ? 'checked' : '',
        cashChecked: b.payment_method !== 'BANK_TRANSFER' ? 'checked' : '', bankChecked: b.payment_method === 'BANK_TRANSFER' ? 'checked' : '',
        rental:money(b.base_price), fees:money(b.service_fee+b.insurance_fee), delivery:money(b.delivery_fee), deposit:money(b.deposit),total:money(b.total_amount), currencyBox:currencyBox(b.id)
    }),true,'modal-checkout');
    const form = dialogRoot.querySelector('form');
    form.booking = b; form.bank = b.paymentSummary?.bank?.configured ? b.paymentSummary.bank : bank;
    updateInstructions(form); mountCurrencyBoxes(dialogRoot);
}
export function updateInstructions(form) {
    const timing = form.elements.timing.value, method = form.elements.method.value, b = form.booking;
    const target = form.querySelector('[data-payment-instructions]');
    const text = method === 'CASH' ? timing === 'AT_PICKUP' ? 'Thanh toán tiền mặt cho chủ xe tại điểm bàn giao, trước khi nhận xe.' : 'Hẹn chủ xe để thanh toán tiền mặt trực tiếp trước giờ nhận. Không thu tiền mặt trực tuyến.' : timing === 'AT_PICKUP' ? 'Chuyển khoản tại điểm bàn giao. Chủ xe kiểm tra đã nhận đủ tiền trước khi giao xe.' : 'Chuyển khoản trước giờ nhận xe. Sau khi chuyển, gửi thông báo để đối soát.';
    target.innerHTML = `<strong>${icon(method==='CASH'?'wallet':'card',18)} ${methodLabel(method)}</strong><p>${text}</p>${method==='BANK_TRANSFER'?bankMarkup(form.bank,b.reference,b.total_amount):''}`;
}
export function paymentPanel(b, {renter, owner, admin}) {
    const s = b.paymentSummary, active = ['PENDING_PAYMENT','CONFIRMED'].includes(b.status), pastGrace = Date.now() > Date.parse(b.start_at) + 30 * 60000;
    const canVerify = (owner || admin) && active && !b.paid_at && !!b.payment_method;
    const canReport = renter && active && !pastGrace && !b.paid_at && b.payment_method === 'BANK_TRANSFER' && b.payment_status !== 'AWAITING_CONFIRMATION' && s.bank.configured;
    return `<section class="portal-card payment-status-panel"><div class="payment-panel-head"><h3>Phương thức và trạng thái</h3>${badge(paymentStatusLabel(s.status),s.status==='PAID'?'green':s.status==='AWAITING_CONFIRMATION'?'blue':'gold')}</div><div class="form-grid"><div><span class="label">Thời điểm thanh toán</span><strong>${timingLabel(s.timing)}</strong></div><div><span class="label">Phương thức thanh toán</span><strong>${methodLabel(s.method)}</strong></div></div><div class="payment-balance"><span>Đã nhận</span><strong>${money(s.paidAmount)}</strong><span>Còn phải thanh toán</span><strong>${money(['CANCELLED','EXPIRED','REJECTED'].includes(b.status)?0:s.remainingAmount)}</strong></div>${b.payment_method==='BANK_TRANSFER'&&active&&!b.paid_at?bankMarkup(s.bank,b.reference,b.total_amount):''}${s.note?`<p class="small muted"><span>Ghi chú đối soát</span>: <span translate="no">${esc(s.note)}</span></p>`:''}${b.payment_status==='AWAITING_CONFIRMATION'&&active?'<p class="payment-help">Đã nhận thông báo chuyển khoản. Giao dịch chưa được tính là đã thanh toán cho đến khi đối soát.</p>':''}${b.payment_timing==='AT_PICKUP'&&!b.paid_at&&active?'<p class="payment-help">Lịch xe đã được giữ. Vui lòng thanh toán đủ tiền thuê, phí và cọc trước khi nhận xe.</p>':''}<div class="payment-panel-actions">${canReport?`<button class="btn btn-primary btn-small" data-action="report-transfer" data-id="${b.id}">Tôi đã chuyển khoản</button>`:''}${canVerify?`<button class="btn btn-success btn-small" data-action="confirm-receipt" data-id="${b.id}">Xác nhận đã nhận tiền</button>`:''}${canVerify&&b.payment_status==='AWAITING_CONFIRMATION'?`<button class="btn btn-outline btn-small" data-action="reject-transfer" data-id="${b.id}">Chưa nhận được tiền</button>`:''}</div></section>`;
}
export async function receiptDialog(id, action) {
    const {booking:b} = await api(`/api/bookings/${Number(id)}`);
    const confirm = action === 'confirm-receipt', report = action === 'report-transfer';
    openDialog(`<div class="modal-head"><span class="preview-badge">${esc(b.reference)}</span><h2>${confirm?'Xác nhận đã nhận tiền':report?'Thông báo chuyển khoản':'Chưa nhận được tiền'}</h2><p>${methodLabel(b.payment_method)} · ${money(b.total_amount)}</p></div><form data-form="${action}" data-id="${b.id}">${confirm?`<div class="field-group"><label class="label">Nhập số tiền thực nhận (VND)</label><input class="field" name="amount" type="number" min="1" step="1" required></div><label class="checkbox-line"><input type="checkbox" name="received" required>Đã kiểm tra và nhận đủ tiền, không chỉ dựa vào ảnh hoặc thông báo của khách.</label>`:report?`<div class="field-group"><label class="label">Mã giao dịch hoặc nội dung chuyển khoản</label><input class="field" name="reference" maxlength="120" value="${esc(b.reference)}" required></div><p class="payment-help">Thông báo này không tự xác nhận đã trả tiền.</p>`:`<div class="field-group"><label class="label">Lý do</label><textarea name="reason" class="field" maxlength="250" required></textarea></div>`}<button type="submit" class="btn btn-primary btn-full">${confirm?'Xác nhận đã nhận đủ tiền':report?'Gửi thông báo':'Yêu cầu kiểm tra lại'}</button></form>`);
}
export async function submitPaymentChoice(form,data) {
    await post(`/api/bookings/${form.dataset.id}/payment-choice`, {timing:data.timing,method:data.method});
    closeDialog(); toast('Đã lưu phương thức thanh toán'); await renderRoute();
}
export async function submitReceipt(form,data,type) {
    await post(`/api/bookings/${form.dataset.id}/${type}`, type==='confirm-receipt'?{amount:Number(data.amount),received:data.received==='on'}:data);
    closeDialog(); toast(type==='confirm-receipt'?'Đã xác nhận nhận đủ tiền':type==='report-transfer'?'Đã gửi thông báo chuyển khoản':'Đã yêu cầu kiểm tra lại'); await renderRoute();
}
export async function bankSettingsSection() {
    const {bank}=await api('/api/admin/payment-settings');
    return renderTemplate('pages/payments/bank-settings',{bankName:esc(bank.bankName),accountNumber:esc(bank.accountNumber),accountHolder:esc(bank.accountHolder)});
}
export async function submitBankSettings(form,data) {
    await post('/api/admin/payment-settings',data); toast('Đã lưu tài khoản ngân hàng'); await renderRoute();
}
