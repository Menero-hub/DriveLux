import { post } from '../../core/api.js';
import { state } from '../../core/state.js';
import { navigate } from '../../core/navigation.js';
import { renderTemplate } from '../../core/templates.js';
import { site, link } from '../../components/navigation.js';
import { toast } from '../../components/feedback.js';
import { esc } from '../../shared/format.js';
import { icon } from '../../shared/icons.js';
export function ownerEnrollmentPage() {
    const user=state.user;
    let form;
    if(!user) form=`<div class="enrollment-intro"><span class="icon-circle">${icon('key',26)}</span><h2>Bắt đầu với chiếc xe của bạn.</h2><p>Đăng nhập hoặc tạo tài khoản người thuê, sau đó đăng ký trở thành chủ xe ngay trên tài khoản đó.</p><button class="btn btn-primary btn-full" data-action="owner-sign-in">Đăng nhập để đăng ký ${icon('arrow',17)}</button></div>`;
    else if(user.role==='ADMIN'||user.role==='STAFF') form=`<div class="enrollment-intro"><span class="icon-circle">${icon('shield',26)}</span><h2>Khu vực thông tin đối tác</h2><p>Đây là trang giới thiệu dành cho mọi tài khoản. Tài khoản quản trị giữ riêng quyền vận hành, không đăng ký hoặc đăng xe cho thuê.</p>${link('/admin','Về trang quản trị','btn btn-dark btn-full')}</div>`;
    else if(user.ownerRegistered) form=`<div class="enrollment-intro"><span class="icon-circle">${icon('circleCheck',26)}</span><h2>Hồ sơ chủ xe đã sẵn sàng.</h2><p>Chuyển sang chế độ chủ xe để quản lý xe và yêu cầu thuê. Các chuyến đã đặt vẫn được giữ trong chế độ người thuê.</p><button class="btn btn-primary btn-full" data-action="switch-role" data-role="OWNER">Mở trung tâm chủ xe ${icon('arrow',17)}</button></div>`;
    else form=renderTemplate('pages/owner/enrollment-form',{fullName:esc(user.fullName),phone:esc(user.phone),cities:state.meta.cities.map(c=>`<option>${esc(c)}</option>`).join(''),arrow:icon('arrow',17)});
    site(renderTemplate('pages/owner/enrollment-page',{form,shield:icon('shield',24),calendar:icon('calendar',24),chart:icon('chart',24)}),'owner');
}
export async function submitOwnerEnrollment(form,data) {
    const {user}=await post('/api/owner/onboard',{fullName:data.fullName,phone:data.phone,city:data.city,acceptTerms:form.elements.acceptTerms.checked});
    state.user=user;
    toast('Đăng ký chủ xe thành công');
    navigate('/owner');
}
