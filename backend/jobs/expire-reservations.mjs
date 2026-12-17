import { nowISO } from '../shared/datetime.mjs';
import { run } from '../database/connection.mjs';
export function cleanupExpired() {
    const now = nowISO();
    run("UPDATE bookings SET status='EXPIRED' WHERE status='PENDING_OWNER' AND owner_deadline<=?", now);
    run("UPDATE bookings SET status='EXPIRED' WHERE status='PENDING_PAYMENT' AND payment_deadline<=? AND (payment_deadline<>start_at OR unixepoch(start_at)+1800<=unixepoch(?))", now, now);
    run("UPDATE payments SET status='FAILED' WHERE status='PENDING' AND type='CHARGE' AND booking_id IN (SELECT id FROM bookings WHERE status IN ('EXPIRED','CANCELLED','REJECTED'))");
    run("UPDATE bookings SET payment_status='UNPAID',payment_reported_at=NULL WHERE paid_at IS NULL AND payment_status='AWAITING_CONFIRMATION' AND status IN ('EXPIRED','CANCELLED','REJECTED')");
    run('DELETE FROM sessions WHERE expires_at<?', Date.now());
}
