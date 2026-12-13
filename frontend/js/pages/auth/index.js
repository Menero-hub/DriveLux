import { openDialog } from '../../components/modal.js';
import { renderTemplate } from '../../core/templates.js';
import { icon } from '../../shared/icons.js';
export function authDialog(type = 'login') {
    const register = type === 'register';
    openDialog(renderTemplate("pages/auth/auth-dialog", {
        "iconSpark": (icon('spark', 16)), "content02": (register ? 'Tạo tài khoản mới' : 'Rất vui khi gặp lại'), "content03": (register ? 'Tham gia cộng đồng khám phá những cung đường mới.' : 'Đăng nhập để tiếp tục hành trình của bạn.'), "content04": (register ? 'register' : 'login'), "content05": (register ? renderTemplate("pages/auth/register-fields-section", {}) : ''), "content06": (register ? 10 : 1), "content07": (register ? 'Ít nhất 10 ký tự, gồm chữ và số' : 'Nhập mật khẩu'), "content08": (register ? 'new-password' : 'current-password'), "content09": (register ? 'Tạo tài khoản' : 'Đăng nhập'), "iconArrow": (icon('arrow', 17)), "content11": (register ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'), "content12": (register ? 'login' : 'register'), "content13": (register ? 'Đăng nhập' : 'Đăng ký ngay')
    }));
}
