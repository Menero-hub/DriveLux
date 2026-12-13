import { state } from '../../core/state.js';
import { authDialog } from '../../pages/auth/index.js';
import { toast } from '../../components/feedback.js';
import { post } from '../../core/api.js';
import { renderRoute } from '../../core/router.js';
export const vehiclesActions = {
    'favorite': async (el) => {
        if (!state.user) {
            authDialog('login');
            return;
        }
        if (state.user.role !== 'RENTER') {
            toast('Chỉ người thuê được lưu xe yêu thích', true);
            return;
        }
        try {
            const { favorite } = await post(`/api/favorites/${el.dataset.id}`, {});
            toast(favorite ? 'Đã lưu xe vào danh sách yêu thích' : 'Đã bỏ lưu xe');
            renderRoute();
        }
        catch (e) {
            toast(e.message, true);
        }
    }
};
