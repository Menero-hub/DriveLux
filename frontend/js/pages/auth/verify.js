import { openDialog } from '../../components/modal.js';
import { toast } from '../../components/feedback.js';
import { post } from '../../core/api.js';
import { esc } from '../../shared/format.js';
import { icon } from '../../shared/icons.js';

let timer = null;

function countdown(seconds) {
    clearInterval(timer);
    let left = seconds;
    const tick = () => {
        const button = document.querySelector('[data-action="register-resend"]');
        if (!button) return clearInterval(timer);
        button.disabled = left > 0;
        button.textContent = left > 0 ? `Gửi lại mã (${left}s)` : 'Gửi lại mã';
        left -= 1;
        if (left < 0) clearInterval(timer);
    };
    tick();
    timer = setInterval(tick, 1000);
}

export function verifyDialog(result) {
    openDialog(`<div class="modal-head"><span class="preview-badge">${icon('lock', 16)} XÁC MINH TÀI KHOẢN</span><h2>Nhập mã xác minh</h2><p><span>Mã 6 số đã được gửi tới email</span> <strong translate="no">${esc(result.email)}</strong><span>. Mã có hiệu lực ${Number(result.expiresInMinutes) || 10} phút.</span></p></div>
<form data-form="register-verify" data-id="${esc(result.verificationId)}" autocomplete="off">
<div class="field-group"><label class="label" for="verify-email">Mã gửi qua Gmail / email</label><input id="verify-email" class="field otp-input" name="emailCode" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="______" autocomplete="one-time-code" /></div>
<button type="submit" class="btn btn-primary btn-full" style="margin-top:11px">Xác minh và tạo tài khoản ${icon('arrow', 17)}</button>
</form>
<div class="switch-auth">Chưa nhận được mã? Kiểm tra cả thư mục Spam. <button type="button" data-action="register-resend" data-id="${esc(result.verificationId)}" disabled>Gửi lại mã</button></div>`);
    countdown(Number(result.resendIn) || 60);
}

export const verifyActions = {
    'register-resend': async el => {
        const result = await post('/api/auth/register/resend', { verificationId: el.dataset.id });
        document.querySelectorAll('.otp-input').forEach(input => { input.value = ''; });
        toast('Đã gửi lại mã xác minh');
        countdown(Number(result.resendIn) || 60);
    }
};
