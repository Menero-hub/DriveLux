import { handlePaymentsRoutes } from '../modules/payments/routes.mjs';
import { handleAirportsRoutes } from '../modules/airports/routes.mjs';
import { handleSystemRoutes } from '../modules/system/routes.mjs';
import { handleAuthRoutes } from '../modules/auth/routes.mjs';
import { handleVehiclesRoutes } from '../modules/vehicles/routes.mjs';
import { handleAccountsRoutes } from '../modules/accounts/routes.mjs';
import { handleFavoritesRoutes } from '../modules/favorites/routes.mjs';
import { handleOwnerRoutes } from '../modules/owner/routes.mjs';
import { handleBookingsRoutes } from '../modules/bookings/routes.mjs';
import { handleAdminRoutes } from '../modules/admin/routes.mjs';
import { handleSupportRoutes } from '../modules/support/routes.mjs';
import { fail } from './response.mjs';
export async function api(req, res, url) {
    for (const handler of [
        handleSystemRoutes, handleAuthRoutes, handleAirportsRoutes, handleVehiclesRoutes, handleAccountsRoutes, handleFavoritesRoutes, handleOwnerRoutes, handleBookingsRoutes, handlePaymentsRoutes, handleSupportRoutes, handleAdminRoutes
    ]) {
        if (await handler(req, res, url))
            return;
    }
    fail(404, 'Không tìm thấy API');
}
