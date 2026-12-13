import { post } from '../../core/api.js';
import { state } from '../../core/state.js';
import { toast } from '../../components/feedback.js';
import { renderRoute } from '../../core/router.js';
import { closeDialog } from '../../components/modal.js';
import { navigate } from '../../core/navigation.js';
export async function submitProfile(form, data, type) {
    const { user } = await post('/api/me/profile', data);
    state.user = user;
    toast('Đã cập nhật hồ sơ');
    renderRoute();
}
export async function submitPassword(form, data, type) {
    await post('/api/me/password', data);
    state.user = null;
    closeDialog();
    toast('Đã đổi mật khẩu. Vui lòng đăng nhập lại.');
    navigate('/');
}
