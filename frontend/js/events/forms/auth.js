import { post } from '../../core/api.js';
import { state } from '../../core/state.js';
import { closeDialog } from '../../components/modal.js';
import { toast } from '../../components/feedback.js';
import { navigate, roleHome } from '../../core/navigation.js';
import { renderRoute } from '../../core/router.js';
export async function submitLogin(form, data, type) {
    const { user } = await post(`/api/auth/${type}`, data);
    state.user = user;
    closeDialog();
    toast(type === 'register' ? 'Tạo tài khoản thành công' : 'Đăng nhập thành công');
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
