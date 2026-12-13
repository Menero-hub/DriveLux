CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL UNIQUE,
  car_id INTEGER NOT NULL REFERENCES cars(id),
  renter_id INTEGER NOT NULL REFERENCES users(id),
  start_at TEXT NOT NULL, end_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','COMPLETED','DISPUTED','CANCELLED','REJECTED','EXPIRED')),
  owner_deadline TEXT, payment_deadline TEXT,
  rental_days INTEGER NOT NULL, base_price INTEGER NOT NULL, service_fee INTEGER NOT NULL,
  insurance_fee INTEGER NOT NULL, delivery_fee INTEGER NOT NULL,
  deposit INTEGER NOT NULL, total_amount INTEGER NOT NULL,
  delivery_method TEXT NOT NULL DEFAULT 'PICKUP',
  cancellation_reason TEXT NOT NULL DEFAULT '', refunded_amount INTEGER NOT NULL DEFAULT 0,
  paid_at TEXT, completed_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bookings_car_time ON bookings(car_id,start_at,end_at,status);
CREATE INDEX IF NOT EXISTS idx_bookings_renter ON bookings(renter_id,created_at);
