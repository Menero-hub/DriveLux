export function migrateRebooking(db) {
    if (!db.prepare('PRAGMA table_info(bookings)').all().some(c => c.name === 'rebook_of'))
        db.exec('ALTER TABLE bookings ADD COLUMN rebook_of INTEGER REFERENCES bookings(id)');
}
