export function migrateOwnerAirports(db) {
    db.exec('BEGIN IMMEDIATE');
    try {
        if (!db.prepare('PRAGMA table_info(sessions)').all().some(c => c.name === 'active_role')) {
            db.exec(`ALTER TABLE sessions ADD COLUMN active_role TEXT;
                UPDATE sessions SET active_role=(SELECT CASE WHEN role='ADMIN' THEN 'ADMIN' WHEN role='USER' AND is_owner=1 THEN 'OWNER' WHEN role='USER' THEN 'RENTER' ELSE 'STAFF' END FROM users WHERE users.id=sessions.user_id);`);
        }
        const columns = { airport_id: 'TEXT', airport_name: "TEXT NOT NULL DEFAULT ''", airport_terminal: "TEXT NOT NULL DEFAULT ''", airport_meeting_point: "TEXT NOT NULL DEFAULT ''", flight_number: "TEXT NOT NULL DEFAULT ''", arrival_at: 'TEXT' };
        const existing = new Set(db.prepare('PRAGMA table_info(bookings)').all().map(c => c.name));
        for (const [name, type] of Object.entries(columns)) if (!existing.has(name)) db.exec(`ALTER TABLE bookings ADD COLUMN ${name} ${type}`);
        db.exec(`CREATE TABLE IF NOT EXISTS owner_registrations (
            user_id INTEGER PRIMARY KEY REFERENCES users(id), contact_name TEXT NOT NULL,
            phone TEXT NOT NULL, city TEXT NOT NULL, terms_version TEXT NOT NULL,
            accepted_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS airports (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL, city TEXT NOT NULL,
            terminal TEXT NOT NULL, meeting_point TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS car_airports (
            car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
            airport_id TEXT NOT NULL REFERENCES airports(id), fee INTEGER NOT NULL CHECK(fee>=0 AND fee<=10000000),
            PRIMARY KEY(car_id,airport_id)
        );
        CREATE INDEX IF NOT EXISTS idx_car_airports_airport ON car_airports(airport_id,car_id);`);
        const key = '2026_11_v16_owner_airports';
        if (!db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(key)) {
            const rows = [
                ['SGN','Tân Sơn Nhất','SGN','Hồ Chí Minh','T1 / T2','Điểm hẹn tại nhà ga đã chọn; xác nhận vị trí với chủ xe trước giờ nhận.',0],
                ['SGN-T3','Ga T3 · Tân Sơn Nhất','SGN','Hồ Chí Minh','T3','Điểm hẹn tại ga T3; xác nhận khu vực được phép dừng đỗ với chủ xe.',1],
                ['HAN','Nội Bài','HAN','Hà Nội','T1 / T2','Điểm hẹn tại nhà ga đã chọn; xác nhận vị trí với chủ xe trước giờ nhận.',2],
                ['DAD','Đà Nẵng','DAD','Đà Nẵng','T1 / T2','Điểm hẹn tại nhà ga đã chọn; xác nhận vị trí với chủ xe trước giờ nhận.',3]
            ];
            for (const row of rows) db.prepare('INSERT OR IGNORE INTO airports(id,name,code,city,terminal,meeting_point,sort_order) VALUES(?,?,?,?,?,?,?)').run(...row);
            if (process.env.NODE_ENV !== 'production') {
                const demoCars = db.prepare("SELECT c.id,c.city FROM cars c JOIN users u ON u.id=c.owner_id WHERE u.email IN ('owner@demo.test','owner2@demo.test')").all();
                for (const car of demoCars) for (const airport of rows.filter(a => a[3] === car.city)) {
                    db.prepare('INSERT OR IGNORE INTO car_airports(car_id,airport_id,fee) VALUES(?,?,?)').run(car.id, airport[0], car.city === 'Hà Nội' ? 300000 : car.city === 'Hồ Chí Minh' ? 180000 : 150000);
                }
            }
            db.prepare('INSERT INTO schema_migrations(name) VALUES(?)').run(key);
        }
        db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
}
