import { paymentDialog, receiptDialog } from '../../pages/payments/index.js';
import { cancelDialog, contactOwnerDialog, inspectionDialog, reconfirmPickupDialog, reviewDialog } from '../../pages/bookings/index.js';
import { toast } from '../../components/feedback.js';
export const bookingsActions = {
    'cancel-booking': el => cancelDialog(el.dataset.id),
    'inspection': el => inspectionDialog(el.dataset.id, el.dataset.type, el.dataset.owner === 'true'),
    'reconfirm-pickup': el => reconfirmPickupDialog(el.dataset.id),
    'contact-owner': el => contactOwnerDialog(el.dataset.id),
    'copy-owner-phone': async el => {
        const phone = el.dataset.phone || '';
        try {
            await navigator.clipboard.writeText(phone);
            toast('Đã sao chép số điện thoại chủ xe');
        } catch {
            toast('Không sao chép được, hãy chọn và sao chép thủ công', true);
        }
    },
    'review': el => reviewDialog(el.dataset.id),
    'pay-demo': el => paymentDialog(el.dataset.id),
    'checkout-payment': el => paymentDialog(el.dataset.id),
    'report-transfer': el => receiptDialog(el.dataset.id,'report-transfer'),
    'confirm-receipt': el => receiptDialog(el.dataset.id,'confirm-receipt'),
    'reject-transfer': el => receiptDialog(el.dataset.id,'reject-transfer')
};
