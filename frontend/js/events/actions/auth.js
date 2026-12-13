import { openDialog } from '../../components/modal.js';
import { renderTemplate } from '../../core/templates.js';
import { icon } from '../../shared/icons.js';
import { authDialog } from '../../pages/auth/index.js';
import { state } from '../../core/state.js';
import { passwordDialog } from '../../pages/account/profile.js';
import { post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { navigate } from '../../core/navigation.js';
export const authActions = {
    'login': () => authDialog('login'),
    'register': () => authDialog('register'),
    'password': () => passwordDialog(),
    'logout': () => openDialog(renderTemplate('pages/auth/logout-dialog',{iconLogout:icon('logout',16)})),
    'switch-role': async el => { const {user}=await post('/api/auth/switch-role',{role:el.dataset.role}); state.user=user; toast(user.role==='OWNER'?'Đã chuyển sang chế độ chủ xe':'Đã chuyển sang chế độ người thuê'); navigate(user.role==='OWNER'?'/owner':'/account'); },
    'owner-sign-in': () => { state.authReturnTo='/owner'; authDialog('login'); }
};
