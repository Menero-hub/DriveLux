-- Sign-ups waiting for the 6-digit Gmail verification code. The account is only created after the code matches.
CREATE TABLE IF NOT EXISTS pending_registrations (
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
