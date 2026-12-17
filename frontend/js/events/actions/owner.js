import { airportSettingsDialog } from '../../pages/owner/airport-settings.js';
import { decisionDialog } from '../../pages/bookings/index.js';
import { maintenanceDialog, pricingDialog } from '../../pages/owner/index.js';
import { photoActions } from '../../pages/owner/photos.js';
import { post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { renderRoute } from '../../core/router.js';

export const ownerActions = {
    ...photoActions,
    'airport-settings': el => airportSettingsDialog(el.dataset.id),
    'owner-accept': el => decisionDialog(el.dataset.id, 'ACCEPT'),
    'owner-reject': el => decisionDialog(el.dataset.id, 'REJECT'),
    'maintenance': el => maintenanceDialog(el.dataset.id),
    'edit-pricing': el => pricingDialog(el.dataset.id),
    'hide-car': async (el) => {
        if (!confirm('Ẩn xe này khỏi kết quả tìm kiếm?'))
            return;
        try {
            await post(`/api/owner/cars/${el.dataset.id}/hide`, {});
            toast('Đã ẩn xe');
            renderRoute();
        }
        catch (e) {
            toast(e.message, true);
        }
    }
};
