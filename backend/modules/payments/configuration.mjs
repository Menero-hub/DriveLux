import { one, run } from '../../database/connection.mjs';
import { safeText } from '../../shared/validation.mjs';
import { fail } from '../../http/response.mjs';
export function bankConfiguration() {
    const row = one('SELECT * FROM payment_configuration WHERE id=1');
    const bank = row ? {bankName: row.bank_name, accountNumber: row.account_number, accountHolder: row.account_holder} : {
        // Default receiving account (MBBank VietQR) until an admin saves another one or .env overrides it.
        bankName: process.env.PAYMENT_BANK_NAME ?? 'MBBank',
        accountNumber: process.env.PAYMENT_BANK_ACCOUNT ?? '0710002190806',
        accountHolder: process.env.PAYMENT_BANK_HOLDER ?? 'NGUYEN TIEN DAT'
    };
    return {...bank, configured: !!(bank.bankName && bank.accountNumber && bank.accountHolder)};
}
export function saveBankConfiguration(data) {
    const bankName = safeText(data.bankName, 100), accountNumber = safeText(data.accountNumber, 24), accountHolder = safeText(data.accountHolder, 100);
    if (!bankName || !accountHolder || !/^\d{6,24}$/.test(accountNumber)) fail(400, 'Nhập tên ngân hàng, chủ tài khoản và số tài khoản gồm 6–24 chữ số');
    run(`INSERT INTO payment_configuration(id,bank_name,account_number,account_holder) VALUES(1,?,?,?)
        ON CONFLICT(id) DO UPDATE SET bank_name=excluded.bank_name,account_number=excluded.account_number,account_holder=excluded.account_holder`, bankName, accountNumber, accountHolder);
    return bankConfiguration();
}
export function bookingBank(booking) {
    try { return JSON.parse(booking.bank_snapshot || '{}'); } catch { return {}; }
}
