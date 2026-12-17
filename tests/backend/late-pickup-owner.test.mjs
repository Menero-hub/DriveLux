import { prepareFixture } from '../fixtures/database.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';

const directory = mkdtempSync(join(tmpdir(), 'drivelux-late-pickup-'));
const file = join(directory, 'test.sqlite');
let base, server, renter, owner, otherOwner;

async function request(path, { cookie, method = 'GET', data } = {}) {
    const response = await fetch(base + path, {
        method,
        headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(data ? { 'Content-Type': 'application/json' } : {})
        },
        body: data ? JSON.stringify(data) : undefined
    });
    return {
        status: response.status,
        body: await response.json(),
        cookie: response.headers.get('set-cookie')?.split(';')[0]
    };
}
const post = (path, data, cookie) => request(path, { method: 'POST', data, cookie });
async function login(email) {
    const r = await post('/api/auth/login', { email, password: 'Admin@123456' });
    assert.equal(r.status, 200);
    return r.cookie;
}

before(async () => {
    const port = await new Promise(resolvePort => {
        const probe = createServer();
        probe.listen(0, '127.0.0.1', () => {
            const p = probe.address().port;
            probe.close(() => resolvePort(p));
        });
    });
    base = `http://127.0.0.1:${port}`;
    prepareFixture(file);
    server = spawn(process.execPath, ['backend/server.mjs'], {
        cwd: resolve(import.meta.dirname, '../..'),
        env: { ...process.env, DB_PATH: file, PORT: String(port), NODE_ENV: 'test' },
        stdio: ['ignore', 'pipe', 'pipe']
    });
    for (let n = 0; n < 80; n++) {
        try {
            if ((await fetch(base + '/api/health')).ok) break;
        } catch {}
        await new Promise(r => setTimeout(r, 60));
    }
    renter = await login('renter@demo.test');
    owner = await login('owner@demo.test');
    otherOwner = await login('owner2@demo.test');
});

after(async () => {
    if (server && server.exitCode === null) {
        server.kill();
        await new Promise(r => server.once('exit', r));
    }
    rmSync(directory, { recursive: true, force: true });
});

test('Booking and vehicle endpoints expose direct car owner contact information for support calls', async () => {
    const carRes = await request('/api/cars/1');
    assert.equal(carRes.status, 200);
    assert.equal(carRes.body.car.ownerName, 'Nguyễn Hoàng Nam');
    assert.equal(carRes.body.car.ownerPhone, '0900000002');

    const startAt = new Date(Date.now() + 5 * 86400000).toISOString();
    const endAt = new Date(Date.parse(startAt) + 86400000).toISOString();
    const created = await post('/api/bookings', { carId: 1, startAt, endAt, deliveryMethod: 'PICKUP' }, renter);
    assert.equal(created.status, 201);
    assert.equal(created.body.booking.ownerContact.fullName, 'Nguyễn Hoàng Nam');
    assert.equal(created.body.booking.ownerContact.phone, '0900000002');
    assert.equal(created.body.booking.ownerContact.email, 'owner@demo.test');
});

test('Within 30 minutes past pickup time, renter can still pay and confirm pickup without needing support', async () => {
    const startAt = new Date(Date.now() + 7 * 86400000).toISOString();
    const endAt = new Date(Date.parse(startAt) + 86400000).toISOString();
    const created = await post('/api/bookings', { carId: 1, startAt, endAt, deliveryMethod: 'PICKUP' }, renter);
    assert.equal(created.status, 201);
    const b = created.body.booking;
    assert.equal((await post(`/api/bookings/${b.id}/payment-choice`, { timing: 'BEFORE_PICKUP', method: 'CASH' }, renter)).status, 200);

    // Move start_at (and payment_deadline) to 20 minutes ago (inside the 30-minute grace window!)
    const twentyMinsAgo = new Date(Date.now() - 20 * 60000).toISOString();
    const tomorrow = new Date(Date.now() + 24 * 3600000).toISOString();
    const db = new DatabaseSync(file);
    db.prepare('UPDATE bookings SET start_at=?, payment_deadline=?, end_at=? WHERE id=?').run(twentyMinsAgo, twentyMinsAgo, tomorrow, b.id);
    db.close();

    // Booking does NOT auto-expire at +20m, renter can switch to AT_PICKUP, owner confirms payment, and BOTH sign pickup normally!
    const fetched = await request(`/api/bookings/${b.id}`, { cookie: renter });
    assert.equal(fetched.body.booking.status, 'PENDING_PAYMENT');
    const switched = await post(`/api/bookings/${b.id}/payment-choice`, { timing: 'AT_PICKUP', method: 'CASH' }, renter);
    assert.equal(switched.status, 200);

    // Reconfirm-pickup is not yet needed while inside the 30-minute grace window
    assert.equal((await post(`/api/bookings/${b.id}/reconfirm-pickup`, {
        mileage: 10000, fuel: 100, paymentMethod: 'CASH', paymentReceived: true, licenseChecked: true
    }, owner)).status, 409);

    assert.equal((await post(`/api/bookings/${b.id}/confirm-receipt`, { received: true, amount: b.total_amount }, owner)).status, 200);
    assert.equal((await post(`/api/bookings/${b.id}/inspection`, { type: 'PICKUP', mileage: 10000, fuel: 100, licenseChecked: true }, owner)).status, 200);
    const renterPickup = await post(`/api/bookings/${b.id}/inspection`, { type: 'PICKUP', mileage: 10000, fuel: 100 }, renter);
    assert.equal(renterPickup.status, 200);
    assert.equal(renterPickup.body.booking.status, 'ACTIVE');

    // Complete trip so car 1 is free for next tests
    await post(`/api/bookings/${b.id}/inspection`, { type: 'RETURN', mileage: 10050, fuel: 100, ownerSelfConfirm: true }, owner);
});

test('More than 30 minutes past pickup time: renter is directed to contact car owner, and owner can unilaterally reconfirm pickup', async () => {
    const startAt = new Date(Date.now() + 10 * 86400000).toISOString();
    const endAt = new Date(Date.parse(startAt) + 2 * 86400000).toISOString();
    const created = await post('/api/bookings', { carId: 1, startAt, endAt, deliveryMethod: 'PICKUP' }, renter);
    assert.equal(created.status, 201);
    const id = created.body.booking.id;
    const total = created.body.booking.total_amount;
    assert.equal((await post(`/api/bookings/${id}/payment-choice`, { timing: 'AT_PICKUP', method: 'CASH' }, renter)).status, 200);

    // Move start_at to 35 minutes ago (> 30 minutes grace period!) while end_at is tomorrow
    const past35m = new Date(Date.now() - 35 * 60000).toISOString();
    const futureEnd = new Date(Date.now() + 21 * 3600000).toISOString();
    const db = new DatabaseSync(file);
    db.prepare('UPDATE bookings SET start_at=?, end_at=? WHERE id=?').run(past35m, futureEnd, id);
    db.close();

    // Renter trying to change payment after 30 minutes is blocked and told to call support (contact car owner)
    const renterPayBlocked = await post(`/api/bookings/${id}/payment-choice`, { timing: 'AT_PICKUP', method: 'BANK_TRANSFER' }, renter);
    assert.equal(renterPayBlocked.status, 409);
    assert.match(renterPayBlocked.body.error, /30 phút.*chủ xe/i);

    // Even if owner confirms receipt, renter trying to self-sign PICKUP after 35 minutes is blocked & told to contact owner
    assert.equal((await post(`/api/bookings/${id}/confirm-receipt`, { received: true, amount: total }, owner)).status, 200);
    const renterInspectBlocked = await post(`/api/bookings/${id}/inspection`, { type: 'PICKUP', mileage: 12000, fuel: 100 }, renter);
    assert.equal(renterInspectBlocked.status, 409);
    assert.match(renterInspectBlocked.body.error, /30 phút.*chủ xe/i);

    // Renter and non-owning owner cannot call reconfirm-pickup
    assert.equal((await post(`/api/bookings/${id}/reconfirm-pickup`, {
        mileage: 12000, fuel: 100, licenseChecked: true
    }, renter)).status, 403);
    assert.equal((await post(`/api/bookings/${id}/reconfirm-pickup`, {
        mileage: 12000, fuel: 100, licenseChecked: true
    }, otherOwner)).status, 403);

    // Owner unilaterally reconfirms pickup -> records both pickup signatures -> ACTIVE
    const reconfirmed = await post(`/api/bookings/${id}/reconfirm-pickup`, {
        mileage: 12500, fuel: 95, notes: 'Khách đến trễ 35 phút, chủ xe tự xác nhận nhận xe lại',
        licenseChecked: true
    }, owner);
    assert.equal(reconfirmed.status, 200);
    assert.equal(reconfirmed.body.booking.status, 'ACTIVE');
    assert.equal(reconfirmed.body.booking.payment_status, 'PAID');
    const pickup = reconfirmed.body.booking.inspections.find(i => i.type === 'PICKUP');
    assert.ok(pickup);
    assert.equal(pickup.owner_confirmed, 1);
    assert.equal(pickup.renter_confirmed, 1);
    assert.equal(pickup.license_checked, 1);

    // Owner unilaterally completes return
    const returned = await post(`/api/bookings/${id}/inspection`, {
        type: 'RETURN', mileage: 12620, fuel: 95, notes: 'Đã nhận lại xe đầy đủ', ownerSelfConfirm: true
    }, owner);
    assert.equal(returned.status, 200);
    assert.equal(returned.body.booking.status, 'COMPLETED');
});

test('Expired booking (>30m past pickup) can be reconfirmed with payment by owner when free, and blocked if slot was rebooked', async () => {
    const startAt = new Date(Date.now() + 20 * 86400000).toISOString();
    const endAt = new Date(Date.parse(startAt) + 86400000).toISOString();
    const created = await post('/api/bookings', { carId: 1, startAt, endAt, deliveryMethod: 'PICKUP' }, renter);
    assert.equal(created.status, 201);
    const expiredId = created.body.booking.id;

    // Force booking to expire with both start_at and end_at in the past -> owner reconfirm shifts window forward
    const db = new DatabaseSync(file);
    db.prepare("UPDATE bookings SET status='EXPIRED', start_at='2026-01-10T08:00:00.000Z', end_at='2026-01-11T08:00:00.000Z', payment_deadline='2026-01-10T08:00:00.000Z' WHERE id=?").run(expiredId);
    db.close();

    // Unpaid expired booking requires paymentReceived: true
    assert.equal((await post(`/api/bookings/${expiredId}/reconfirm-pickup`, {
        mileage: 20000, fuel: 100, paymentMethod: 'CASH', paymentReceived: false, licenseChecked: true
    }, owner)).status, 400);

    const recovered = await post(`/api/bookings/${expiredId}/reconfirm-pickup`, {
        mileage: 20000, fuel: 100, paymentMethod: 'CASH', paymentReceived: true, licenseChecked: true
    }, owner);
    assert.equal(recovered.status, 200);
    assert.equal(recovered.body.booking.status, 'ACTIVE');
    assert.equal(recovered.body.booking.payment_status, 'PAID');
    assert.ok(Date.parse(recovered.body.booking.end_at) > Date.now() + 20 * 3600000);

    await post(`/api/bookings/${expiredId}/inspection`, {
        type: 'RETURN', mileage: 20050, fuel: 100, ownerSelfConfirm: true
    }, owner);

    const slotStart = new Date(Date.now() + 30 * 86400000).toISOString();
    const slotEnd = new Date(Date.parse(slotStart) + 86400000).toISOString();
    const first = await post('/api/bookings', { carId: 1, startAt: slotStart, endAt: slotEnd, deliveryMethod: 'PICKUP' }, renter);
    assert.equal(first.status, 201);
    const db2 = new DatabaseSync(file);
    db2.prepare("UPDATE bookings SET status='EXPIRED' WHERE id=?").run(first.body.booking.id);
    db2.close();

    const second = await post('/api/bookings', { carId: 1, startAt: slotStart, endAt: slotEnd, deliveryMethod: 'PICKUP' }, renter);
    assert.equal(second.status, 201);

    const conflict = await post(`/api/bookings/${first.body.booking.id}/reconfirm-pickup`, {
        mileage: 21000, fuel: 100, paymentMethod: 'CASH', paymentReceived: true, licenseChecked: true
    }, owner);
    assert.equal(conflict.status, 409);
});
