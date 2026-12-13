import { paymentDialog, receiptDialog } from '../../pages/payments/index.js';
import { cancelDialog, inspectionDialog, reviewDialog } from '../../pages/bookings/index.js';
import { closeDialog, openDialog } from '../../components/modal.js';
import { icon } from '../../shared/icons.js';
import { post } from '../../core/api.js';
import { toast } from '../../components/feedback.js';
import { renderRoute } from '../../core/router.js';
export const bookingsActions = {
    'cancel-booking': el => cancelDialog(el.dataset.id),
    'inspection': el => inspectionDialog(el.dataset.id, el.dataset.type, el.dataset.owner === 'true'),
    'review': el => reviewDialog(el.dataset.id),
    'pay-demo': el => paymentDialog(el.dataset.id),
    'checkout-payment': el => paymentDialog(el.dataset.id),
    'report-transfer': el => receiptDialog(el.dataset.id,'report-transfer'),
    'confirm-receipt': el => receiptDialog(el.dataset.id,'confirm-receipt'),
    'reject-transfer': el => receiptDialog(el.dataset.id,'reject-transfer')
};
