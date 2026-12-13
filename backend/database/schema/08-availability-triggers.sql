CREATE TRIGGER IF NOT EXISTS trg_booking_no_overlap_insert
  BEFORE INSERT ON bookings
  WHEN NEW.status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','DISPUTED')
  BEGIN
    SELECT RAISE(ABORT,'OVERLAPPING_BOOKING') WHERE EXISTS (
      SELECT 1 FROM bookings b WHERE b.car_id=NEW.car_id
      AND b.status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','DISPUTED')
      AND unixepoch(NEW.start_at) < unixepoch(b.end_at)+7200
      AND unixepoch(NEW.end_at)+7200 > unixepoch(b.start_at)
    );
    SELECT RAISE(ABORT,'VEHICLE_MAINTENANCE') WHERE EXISTS (
      SELECT 1 FROM maintenance m WHERE m.car_id=NEW.car_id
      AND unixepoch(NEW.start_at) < unixepoch(m.end_at)+7200
      AND unixepoch(NEW.end_at)+7200 > unixepoch(m.start_at)
    );
  END;
CREATE TRIGGER IF NOT EXISTS trg_booking_no_overlap_update
  BEFORE UPDATE OF start_at,end_at,status ON bookings
  WHEN NEW.status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','DISPUTED')
  BEGIN
    SELECT RAISE(ABORT,'OVERLAPPING_BOOKING') WHERE EXISTS (
      SELECT 1 FROM bookings b WHERE b.car_id=NEW.car_id AND b.id<>NEW.id
      AND b.status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','DISPUTED')
      AND unixepoch(NEW.start_at) < unixepoch(b.end_at)+7200
      AND unixepoch(NEW.end_at)+7200 > unixepoch(b.start_at)
    );
  END;
CREATE TRIGGER IF NOT EXISTS trg_maintenance_no_overlap
  BEFORE INSERT ON maintenance
  BEGIN
    SELECT RAISE(ABORT,'MAINTENANCE_OVERLAP') WHERE EXISTS (
      SELECT 1 FROM bookings b WHERE b.car_id=NEW.car_id
      AND b.status IN ('PENDING_OWNER','PENDING_PAYMENT','CONFIRMED','ACTIVE','RETURN_PENDING','DISPUTED')
      AND unixepoch(NEW.start_at) < unixepoch(b.end_at)+7200
      AND unixepoch(NEW.end_at)+7200 > unixepoch(b.start_at)
    );
  END;
