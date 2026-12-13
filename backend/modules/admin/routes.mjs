import { requireAdmin } from '../auth/service.mjs';
import { handleAdminDashboard } from './dashboard.mjs';
import { handleAdminVehicles } from './vehicles.mjs';
import { handleAdminUsers } from './users.mjs';
import { handleAdminSettings } from './settings.mjs';
import { handleAdminDisputes } from './disputes.mjs';
import { handleAdminAudit } from './audit.mjs';
export async function handleAdminRoutes(req, res, url) {
    if (!url.pathname.startsWith('/api/admin/'))
        return false;
    const admin = requireAdmin(req);
    for (const handler of [
        handleAdminDashboard, handleAdminVehicles, handleAdminUsers, handleAdminSettings, handleAdminDisputes, handleAdminAudit
    ]) {
        if (await handler(req, res, url, admin))
            return true;
    }
    return false;
}
