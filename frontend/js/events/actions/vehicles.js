import { state } from '../../core/state.js';
import { authDialog } from '../../pages/auth/index.js';
import { toast } from '../../components/feedback.js';
import { post } from '../../core/api.js';
import { renderRoute } from '../../core/router.js';
import { hideSearchSuggestions, refreshListingLive } from '../../pages/vehicles/listing.js';

export const vehiclesActions = {
    'pick-suggestion': async (el) => {
        const form = document.querySelector('form[data-form="filters"]');
        if (!form) return;
        if (form.elements.q) form.elements.q.value = el.dataset.q || '';
        hideSearchSuggestions();
        await refreshListingLive(form, { pushHistory: true });
    },
    'quick-filter': async (el) => {
        const form = document.querySelector('form[data-form="filters"]');
        if (!form) return;
        const type = el.dataset.filterType;
        const val = el.dataset.filterValue || '';
        if (type === 'reset') {
            for (const field of form.elements) {
                if (field.name) field.value = '';
            }
        } else if (type === 'category' && form.elements.category) {
            form.elements.category.value = form.elements.category.value === val ? '' : val;
        } else if (type === 'q' && form.elements.q) {
            form.elements.q.value = form.elements.q.value === val ? '' : val;
        }
        hideSearchSuggestions();
        await refreshListingLive(form, { pushHistory: true });
    },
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
