import { submitPaymentChoice, submitReceipt, submitBankSettings } from '../../pages/payments/index.js';
import { submitOwnerEnrollment } from '../../pages/owner/enrollment.js';
import { submitAirportSettings } from '../../pages/owner/airport-settings.js';
import { submitLogin, submitLogout, submitRegisterVerify } from './auth.js';
import { submitAirportSearch, submitFilters, submitHomeSearch } from './search.js';
import { submitBook, submitCancelBooking, submitDecision, submitInspection, submitReconfirmPickup, submitReview } from './bookings.js';
import { submitPassword, submitProfile } from './account.js';
import { submitEditCarPhotos, submitMaintenance, submitNewCar, submitPricing } from './owner.js';
import { submitResolveDispute, submitSettings, submitSupportReply } from './admin.js';
import { submitSupportChat } from '../../components/support-chat.js';
export const formHandlers = {
    "payment-choice": submitPaymentChoice, "report-transfer": submitReceipt, "confirm-receipt": submitReceipt, "reject-transfer": submitReceipt, "payment-settings": submitBankSettings,
    "owner-enrollment": submitOwnerEnrollment, "airport-settings": submitAirportSettings, "logout": submitLogout, "login": submitLogin, "register": submitLogin, "register-verify": submitRegisterVerify, "home-search": submitHomeSearch, "airport-search": submitAirportSearch, "filters": submitFilters, "book": submitBook, "profile": submitProfile, "password": submitPassword, "new-car": submitNewCar, "edit-car-photos": submitEditCarPhotos, "decision": submitDecision, "cancel-booking": submitCancelBooking, "inspection": submitInspection, "reconfirm-pickup": submitReconfirmPickup, "review": submitReview, "settings": submitSettings, "pricing": submitPricing, "resolve-dispute": submitResolveDispute, "maintenance": submitMaintenance, "support-chat": submitSupportChat, "support-reply": submitSupportReply
};
