import { authActions } from './auth.js';
import { galleryActions } from './gallery.js';
import { navigationActions } from './navigation.js';
import { vehiclesActions } from './vehicles.js';
import { ownerActions } from './owner.js';
import { adminActions } from './admin.js';
import { bookingsActions } from './bookings.js';
import { shareActions } from '../../pages/share/index.js';
import { supportActions } from '../../components/support-chat.js';
import { verifyActions } from '../../pages/auth/verify.js';
export const actionHandlers = {
    ...authActions, ...galleryActions, ...navigationActions, ...vehiclesActions, ...ownerActions, ...adminActions, ...bookingsActions, ...shareActions, ...supportActions, ...verifyActions
};
