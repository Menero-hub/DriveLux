import { requireAdmin } from '../auth/service.mjs';
import { body, send } from '../../http/response.mjs';
import { bankConfiguration, saveBankConfiguration } from './configuration.mjs';
import { adminAudit } from '../audit/service.mjs';
export async function handlePaymentsRoutes(req, res, url) {
    if (url.pathname !== '/api/admin/payment-settings') return false;
    const admin = requireAdmin(req);
    if (req.method === 'GET') return send(res, 200, {bank: bankConfiguration()});
    if (req.method === 'POST') {
        const bank = saveBankConfiguration(await body(req));
        adminAudit(admin, 'PAYMENT_BANK_UPDATED', 1, bank.bankName + ' ••••' + bank.accountNumber.slice(-4));
        return send(res, 200, {bank});
    }
    return false;
}
