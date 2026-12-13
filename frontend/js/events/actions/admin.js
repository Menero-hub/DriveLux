import { decisionDialog } from '../../pages/bookings/index.js';
import { disputeDialog } from '../../pages/admin/index.js';
import { post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { renderRoute } from '../../core/router.js';
export const adminActions = {
    'admin-car-approve': el => decisionDialog(el.dataset.id, 'APPROVE', 'admin'),
    'admin-car-reject': el => decisionDialog(el.dataset.id, 'REJECT', 'admin'),
    'resolve-dispute': el => disputeDialog(el.dataset.id),
    'admin-user-verify': async (el) => {
        if (!confirm('Xác nhận cập nhật trạng thái duyệt hồ sơ?'))
            return;
        try {
            await post(`/api/admin/users/${el.dataset.id}/verification`, {
                verified: el.dataset.verified === '1', note: 'Duyệt hồ sơ theo quy trình quản trị'
            });
            toast('Đã cập nhật hồ sơ');
            renderRoute();
        }
        catch (e) {
            toast(e.message, true);
        }
    }
};
