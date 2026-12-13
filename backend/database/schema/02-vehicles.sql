CREATE TABLE IF NOT EXISTS cars (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  brand TEXT NOT NULL, model TEXT NOT NULL, year INTEGER NOT NULL,
  category TEXT NOT NULL, seats INTEGER NOT NULL, transmission TEXT NOT NULL,
  fuel TEXT NOT NULL, city TEXT NOT NULL, location TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '',
  price_day INTEGER NOT NULL CHECK(price_day > 0),
  weekend_price INTEGER NOT NULL DEFAULT 0,
  deposit INTEGER NOT NULL DEFAULT 3000000,
  km_limit INTEGER NOT NULL DEFAULT 300,
  excess_km_fee INTEGER NOT NULL DEFAULT 5000,
  instant_book INTEGER NOT NULL DEFAULT 0,
  delivery_fee INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','HIDDEN')),
  insurance_expiry TEXT NOT NULL, inspection_expiry TEXT NOT NULL,
  features TEXT NOT NULL DEFAULT '[]',
  admin_note TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_cars_lookup ON cars(status,city,category,price_day);
CREATE TABLE IF NOT EXISTS car_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  car_id INTEGER NOT NULL REFERENCES cars(id) ON DELETE CASCADE,
  url TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL CHECK(sort_order >= 0),
  UNIQUE(car_id,url), UNIQUE(car_id,sort_order)
);
CREATE TABLE IF NOT EXISTS schema_migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS maintenance (
  id INTEGER PRIMARY KEY AUTOINCREMENT, car_id INTEGER NOT NULL REFERENCES cars(id),
  start_at TEXT NOT NULL, end_at TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT 'Bảo dưỡng',
  CHECK(end_at > start_at)
);
