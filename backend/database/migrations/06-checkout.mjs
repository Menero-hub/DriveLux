export function migrateCheckout(db) {
    const fields = new Set(db.prepare('PRAGMA table_info(bookings)').all().map(row => row.name));
    const additions = {
        payment_timing: "TEXT CHECK(payment_timing IN ('BEFORE_PICKUP','AT_PICKUP'))",
        payment_method: "TEXT CHECK(payment_method IN ('CASH','BANK_TRANSFER'))",
        payment_status: "TEXT NOT NULL DEFAULT 'UNPAID' CHECK(payment_status IN ('UNPAID','AWAITING_CONFIRMATION','PAID'))",
        payment_selected_at: 'TEXT',
        payment_reported_at: 'TEXT',
        payment_confirmed_by: 'INTEGER REFERENCES users(id)',
        payment_note: "TEXT NOT NULL DEFAULT ''",
        bank_snapshot: "TEXT NOT NULL DEFAULT '{}'"
    };
    db.exec('BEGIN IMMEDIATE');
    try {
        for (const [name, type] of Object.entries(additions)) {
            if (!fields.has(name)) db.exec(`ALTER TABLE bookings ADD COLUMN ${name} ${type}`);
        }
        db.exec("UPDATE bookings SET payment_status='PAID' WHERE paid_at IS NOT NULL AND payment_status='UNPAID'");
        db.exec(`CREATE TABLE IF NOT EXISTS payment_configuration (
            id INTEGER PRIMARY KEY CHECK(id=1), bank_name TEXT NOT NULL DEFAULT '',
            account_number TEXT NOT NULL DEFAULT '', account_holder TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS exchange_rate_cache (
            base TEXT PRIMARY KEY, payload TEXT NOT NULL
        );`);
        db.exec('COMMIT');
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}
