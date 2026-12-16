// Records when an account's email address was confirmed with a one-time Gmail verification code.
export function migrateVerification(db) {
    const userColumns = new Set(db.prepare('PRAGMA table_info(users)').all().map(row => row.name));
    if (!userColumns.has('email_verified_at')) db.exec('ALTER TABLE users ADD COLUMN email_verified_at TEXT');

    const pendingColumns = new Set(db.prepare('PRAGMA table_info(pending_registrations)').all().map(row => row.name));
    if (pendingColumns.size > 0 && (!pendingColumns.has('remote_token') || pendingColumns.has('sms_code_hash'))) {
        db.exec(`
            DROP TABLE IF EXISTS pending_registrations;
            CREATE TABLE pending_registrations (
                id TEXT PRIMARY KEY,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL,
                phone TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                email_code_hash TEXT NOT NULL DEFAULT '',
                remote_token TEXT NOT NULL DEFAULT '',
                attempts INTEGER NOT NULL DEFAULT 0,
                expires_at INTEGER NOT NULL,
                last_sent_at INTEGER NOT NULL,
                created_at INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_pending_registrations_email ON pending_registrations(email);
        `);
    }
}
