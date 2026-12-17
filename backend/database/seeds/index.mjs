import { hashPassword } from '../../security/password.mjs';

// Only the administrator and operational settings are initialized in the application.
export function seedDatabase(db) {
    const production = process.env.NODE_ENV === 'production';
    const email = String(process.env.ADMIN_EMAIL || (production ? '' : 'admin@drivelux.local')).trim().toLowerCase();
    const password = String(process.env.ADMIN_PASSWORD || (production ? '' : 'Admin@123456'));
    db.exec('BEGIN IMMEDIATE');
    try {
        if (production && db.prepare("SELECT 1 FROM users WHERE email IN ('admin@demo.test','owner@demo.test','owner2@demo.test','renter@demo.test','admin@drivelux.local')").get())
            throw new Error('Production cannot use a development database. Use a fresh DB_PATH.');
        if (!db.prepare("SELECT 1 FROM users WHERE role='ADMIN'").get()) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < (production ? 14 : 10) || (production && (email === 'admin@drivelux.local' || password === 'Admin@123456')))
                throw new Error('Configure a valid ADMIN_EMAIL and ADMIN_PASSWORD (14+ characters in production).');
            const adminPhone = String(process.env.ADMIN_PHONE || '0900000001').trim();
            db.prepare('INSERT INTO users(full_name,email,phone,password_hash,role,is_owner,verified) VALUES (?,?,?,?,?,?,?)')
                .run('Quản trị DriveLux', email, adminPhone, hashPassword(password), 'ADMIN', 0, 1);
        }
        for (const [key, value] of Object.entries({
            serviceFeePercent: '5', insuranceFeePercent: '10', commissionPercent: '15', bookingBufferHours: '2', ownerApprovalMinutes: '120', paymentMinutes: '30', lateGraceMinutes: '30'
        })) db.prepare('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)').run(key, value);
        db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
}
