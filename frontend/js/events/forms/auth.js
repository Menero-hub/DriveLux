import { post } from '../../core/api.js';
import { state } from '../../core/state.js';
import { closeDialog } from '../../components/modal.js';
import { toast } from '../../components/feedback.js';
import { navigate, roleHome } from '../../core/navigation.js';
import { renderRoute } from '../../core/router.js';
import { verifyDialog } from '../../pages/auth/verify.js';
export async function submitLogin(form, data, type) {
    const result = await post(`/api/auth/${type}`, data);
    // Sign-up step 1 done: codes were sent to the email and phone, ask for them before creating the account.
    if (result.pending) return verifyDialog(result);
    afterAuth(result.user, type === 'register' ? 'Tạo tài khoản thành công' : 'Đăng nhập thành công');
}
export async function submitRegisterVerify(form, data) {
    const { user } = await post('/api/auth/register/verify', { verificationId: form.dataset.id, emailCode: data.emailCode });
    afterAuth(user, 'Xác minh thành công, tài khoản đã được tạo');
}
function afterAuth(user, message) {
    state.user = user;
    closeDialog();
    toast(message);
    if (state.authReturnTo) { const destination=state.authReturnTo; state.authReturnTo=null; navigate(destination); return; }
    if (user.role === 'OWNER' || user.role === 'ADMIN' || !location.pathname.startsWith('/cars'))
        navigate(roleHome());
    else
        renderRoute();
}

export async function submitLogout() {
    await post('/api/auth/logout',{});
    state.user=null;
    state.authReturnTo=null;
    toast('Đã đăng xuất');
    navigate('/');
}
