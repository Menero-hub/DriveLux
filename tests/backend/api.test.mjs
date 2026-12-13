import { prepareFixture } from '../fixtures/database.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { createDatabase } from '../fixtures/database.mjs';
const temp = mkdtempSync(join(tmpdir(), 'drivelux-tests-'));
const dbFile = join(temp, 'test.sqlite');
let server, base;
async function findPort() { return new Promise((resolvePort, reject) => { const s = createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolvePort(p)); }); }); }
async function request(path, options = {}) {
    const { cookie, json, method = 'GET' } = options;
    const headers = {};
    if (cookie)
        headers.Cookie = cookie;
    if (json) {
        headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(base + path, {
        method, headers, body: json ? JSON.stringify(json) : undefined
    });
    let body;
    try {
        body = await res.json();
    }
    catch {
        body = {};
    }
    return {
        status: res.status, body, cookie: res.headers.get('set-cookie')?.split(';')[0]
    };
}
const post = (path, json, cookie) => request(path, {
    method: 'POST', json, cookie
});
async function login(email, password = 'Admin@123456') { const res = await post('/api/auth/login', {
    email, password
}); assert.equal(res.status, 200); return res.cookie; }
function dates(minutesUntil = 180, hours = 28) { const start = new Date(Date.now() + minutesUntil * 60000).toISOString(); const end = new Date(Date.parse(start) + hours * 3600000).toISOString(); return {
    startAt: start, endAt: end
}; }
before(async () => {
    const port = await findPort();
    base = `http://127.0.0.1:${port}`;
    prepareFixture(dbFile);
    server=spawn(process.execPath, [
        'backend/server.mjs'
    ], {
        cwd: resolve(import.meta.dirname, '../..'), env: {
            ...process.env, DB_PATH: dbFile, PORT: String(port), NODE_ENV: 'test', ENABLE_DEMO_PAYMENTS: 'true'
        }, stdio: [
            'ignore', 'pipe', 'pipe'
        ]
    });
    let trace = '';
    server.stderr.on('data', d => trace += d.toString());
    for (let i = 0; i < 80; i++) {
        if (server.exitCode !== null)
            throw new Error(`Server exited early: ${trace}`);
        try {
            const r = await fetch(base + '/api/health');
            if (r.ok)
                return;
        }
        catch { }
        await new Promise(r => setTimeout(r, 100));
    }
    throw new Error('Server did not start: ' + trace);
});
after(async () => { server?.kill('SIGTERM'); await new Promise(r => setTimeout(r, 200)); rmSync(temp, {
    recursive: true, force: true
}); });
test('Health, inventory, pricing and date validation', async () => {
    const h = await request('/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.body.demoPayments, true);
    const list = await request('/api/cars');
    assert.equal(list.status, 200);
    assert.equal(list.body.total, 8);
    assert.equal(list.body.cars.length, 8);
    const filtered = await request('/api/cars?city=' + encodeURIComponent('Hà Nội'));
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.total, 4);
    const filterPrice = await request('/api/cars?maxPrice=1000000');
    assert.equal(filterPrice.body.cars.length, 1);
    const d = dates(180, 29);
    const q = await request(`/api/cars/1/quote?start=${encodeURIComponent(d.startAt)}&end=${encodeURIComponent(d.endAt)}`);
    assert.equal(q.status, 200);
    assert.equal(q.body.price.rentalDays, 2);
    assert.equal(q.body.available, true);
    assert.equal(q.body.price.totalAmount, q.body.price.basePrice + q.body.price.serviceFee + q.body.price.insuranceFee + q.body.price.deposit);
    const bad = await request(`/api/cars/1/quote?start=${encodeURIComponent(d.startAt)}&end=${encodeURIComponent(new Date(Date.parse(d.startAt) + 3600000).toISOString())}`);
    assert.equal(bad.status, 400);
});
test('Authentication, authorization, and registration verification gate', async () => {
    assert.equal((await request('/api/me/bookings')).status, 401);
    const wrong = await post('/api/auth/login', {
        email: 'admin@drivelux.local', password: 'wrong'
    });
    assert.equal(wrong.status, 401);
    const registered = await post('/api/auth/register', {
        fullName: 'Test Renter', email: 'new-renter@example.test', password: 'StrongPass99', phone: '0900000012'
    });
    assert.equal(registered.status, 201);
    assert.equal(registered.body.user.verified, false);
    const unauthorized = await request('/api/admin/users', {
        cookie: registered.cookie
    });
    assert.equal(unauthorized.status, 403);
    const d = dates(180, 28);
    const blocked = await post('/api/bookings', {
        carId: 1, ...d, deliveryMethod: 'PICKUP'
    }, registered.cookie);
    assert.equal(blocked.status, 403);
    const admin = await login('admin@drivelux.local');
    assert.equal((await post(`/api/admin/users/${registered.body.user.id}/verification`, {
        verified: true
    }, admin)).status, 200);
    const session = await request('/api/auth/me', {
        cookie: registered.cookie
    });
    assert.equal(session.body.user.verified, true);
});
test('Owner approval, payment idempotency, availability, cancellation and pending refund', async () => {
    const renter = await login('renter@demo.test');
    const owner = await login('owner@demo.test');
    const another = await login('owner2@demo.test');
    const anotherRenter = await login('new-renter@example.test', 'StrongPass99');
    const d = dates(300, 30);
    const booking = await post('/api/bookings', {
        carId: 2, ...d, deliveryMethod: 'PICKUP'
    }, renter);
    assert.equal(booking.status, 201);
    assert.equal(booking.body.booking.status, 'PENDING_OWNER');
    const id = booking.body.booking.id;
    const conflict = await post('/api/bookings', {
        carId: 2, ...d, deliveryMethod: 'PICKUP'
    }, anotherRenter);
    assert.equal(conflict.status, 409);
    const ownAttempt = await post('/api/bookings', {
        carId: 2, ...d, deliveryMethod: 'PICKUP'
    }, owner);
    assert.equal(ownAttempt.status, 403);
    assert.equal((await post('/api/bookings', {
        carId: 2, ...d, deliveryMethod: 'PICKUP'
    }, another)).status, 403);
    const badDecision = await post(`/api/bookings/${id}/owner-decision`, {
        decision: 'ACCEPT'
    }, another);
    assert.equal(badDecision.status, 403);
    const approved = await post(`/api/bookings/${id}/owner-decision`, {
        decision: 'ACCEPT'
    }, owner);
    assert.equal(approved.status, 200);
    assert.equal(approved.body.booking.status, 'PENDING_PAYMENT');
    const payment = await post(`/api/bookings/${id}/pay-demo`, {}, renter);
    assert.equal(payment.status, 200);
    assert.equal(payment.body.booking.status, 'CONFIRMED');
    const again = await post(`/api/bookings/${id}/pay-demo`, {}, renter);
    assert.equal(again.status, 200);
    assert.equal(again.body.alreadyProcessed, true);
    assert.equal(payment.body.booking.payments.filter(x => x.type === 'CHARGE').length, 1);
    const preview = await request(`/api/bookings/${id}/cancel-preview`, {
        cookie: renter
    });
    assert.equal(preview.status, 200);
    assert.ok(preview.body.refund >= preview.body.deposit);
    const cancelled = await post(`/api/bookings/${id}/cancel`, {
        reason: 'Thay đổi lịch cá nhân'
    }, renter);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.booking.status, 'CANCELLED');
    assert.ok(cancelled.body.booking.payments.some(x => x.type === 'REFUND' && x.status === 'PENDING'));
    const reopened = await request(`/api/cars/2/quote?start=${encodeURIComponent(d.startAt)}&end=${encodeURIComponent(d.endAt)}`);
    assert.equal(reopened.body.available, true);
});
test('Full demonstration rental lifecycle: pay, both parties sign handover/return, review', async () => {
    const renter = await login('renter@demo.test');
    const owner = await login('owner@demo.test');
    const d = dates(30, 5);
    const created = await post('/api/bookings', {
        carId: 1, ...d, deliveryMethod: 'PICKUP'
    }, renter);
    assert.equal(created.status, 201);
    assert.equal(created.body.booking.status, 'PENDING_PAYMENT');
    const id = created.body.booking.id;
    assert.equal((await post(`/api/bookings/${id}/pay-demo`, {}, renter)).status, 200);
    const missingCheck = await post(`/api/bookings/${id}/inspection`, {
        type: 'PICKUP', mileage: 11000, fuel: 100
    }, owner);
    assert.equal(missingCheck.status, 400);
    const pickupOwner = await post(`/api/bookings/${id}/inspection`, {
        type: 'PICKUP', mileage: 11000, fuel: 100, licenseChecked: true
    }, owner);
    assert.equal(pickupOwner.status, 200);
    assert.equal(pickupOwner.body.booking.status, 'CONFIRMED');
    const pickupRenter = await post(`/api/bookings/${id}/inspection`, {
        type: 'PICKUP', mileage: 11000, fuel: 100
    }, renter);
    assert.equal(pickupRenter.status, 200);
    assert.equal(pickupRenter.body.booking.status, 'ACTIVE');
    const returnedOwner = await post(`/api/bookings/${id}/inspection`, {
        type: 'RETURN', mileage: 11100, fuel: 100
    }, owner);
    assert.equal(returnedOwner.status, 200);
    assert.equal(returnedOwner.body.booking.status, 'RETURN_PENDING');
    const returnedRenter = await post(`/api/bookings/${id}/inspection`, {
        type: 'RETURN', mileage: 11100, fuel: 100
    }, renter);
    assert.equal(returnedRenter.status, 200);
    assert.equal(returnedRenter.body.booking.status, 'COMPLETED');
    assert.ok(returnedRenter.body.booking.payments.some(p => p.type === 'DEPOSIT_REFUND' && p.status === 'PENDING'));
    const review = await post(`/api/bookings/${id}/review`, {
        rating: 5, comment: 'Xe rất sạch và dễ lái'
    }, renter);
    assert.equal(review.status, 201);
    const duplicateReview = await post(`/api/bookings/${id}/review`, {
        rating: 5
    }, renter);
    assert.equal(duplicateReview.status, 409);
});
test('Owner listing and administrator approval; price snapshot unaffected by new settings', async () => {
    const owner = await login('owner@demo.test'), admin = await login('admin@drivelux.local'), renter = await login('renter@demo.test');
    const listing = await post('/api/owner/cars', {
        brand: 'Kia', model: 'Seltos', year: 2024, seats: 5, category: 'SUV', transmission: 'Tự động', fuel: 'Xăng', city: 'Hà Nội', location: 'Hai Bà Trưng, Hà Nội', priceDay: 990000, weekendPrice: 1100000, deposit: 3000000, kmLimit: 300, deliveryFee: 100000, insuranceExpiry: '2028-12-31', inspectionExpiry: '2028-12-31'
    }, owner);
    assert.equal(listing.status, 201);
    assert.equal(listing.body.car.status, 'PENDING');
    const id = listing.body.car.id;
    const old = await request('/api/cars');
    assert.equal(old.body.cars.some(c => c.id === id), false);
    const approval = await post(`/api/admin/cars/${id}/decision`, {
        decision: 'APPROVE'
    }, admin);
    assert.equal(approval.status, 200);
    assert.equal(approval.body.car.status, 'APPROVED');
    const d = dates(600, 28);
    const req = await post('/api/bookings', {
        carId: id, ...d, deliveryMethod: 'PICKUP'
    }, renter);
    assert.equal(req.status, 201);
    const cost = req.body.booking.service_fee;
    const change = await post('/api/admin/settings', {
        serviceFeePercent: 8
    }, admin);
    assert.equal(change.status, 200);
    const current = await request(`/api/bookings/${req.body.booking.id}`, {
        cookie: renter
    });
    assert.equal(current.body.booking.service_fee, cost);
});
test('Database-level trigger rejects overlapping reservations, including 2-hour buffer', () => {
    const isolated = createDatabase(':memory:');
    const start = new Date(Date.now() + 48 * 3600000).toISOString(), end = new Date(Date.parse(start) + 24 * 3600000).toISOString();
    const base = [
        `TEST-${Date.now()}`, 1, 3, start, end, 'PENDING_OWNER', 1, 1000000, 50000, 100000, 0, 3000000, 4150000, 'PICKUP'
    ];
    const add = isolated.prepare('INSERT INTO bookings(reference,car_id,renter_id,start_at,end_at,status,rental_days,base_price,service_fee,insurance_fee,delivery_fee,deposit,total_amount,delivery_method) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
    add.run(...base);
    assert.throws(() => add.run(...[
        ...base.slice(0, 3), new Date(Date.parse(end) + 3600000).toISOString(), new Date(Date.parse(end) + 25 * 3600000).toISOString(), ...base.slice(5)
    ].map((v, i) => i === 0 ? 'SECOND-' + v : v)), /OVERLAPPING_BOOKING/);
    isolated.close();
});
test('Exclusive roles enforce renter, owner and admin access across server APIs', async () => {
    const renter = await login('renter@demo.test'), owner = await login('owner@demo.test'), admin = await login('admin@drivelux.local');
    for (const [cookie, role] of [
        [
            renter, 'RENTER'
        ], [
            owner, 'OWNER'
        ], [
            admin, 'ADMIN'
        ]
    ]) {
        const identity = await request('/api/auth/me', {
            cookie
        });
        assert.equal(identity.status, 200);
        assert.equal(identity.body.user.role, role);
    }
    assert.equal((await request('/api/me/bookings', {
        cookie: renter
    })).status, 200);
    assert.equal((await request('/api/owner/cars', {
        cookie: owner
    })).status, 200);
    assert.equal((await request('/api/admin/stats', {
        cookie: admin
    })).status, 200);
    const d = dates(20000, 25);
    const attempts = [
        request('/api/owner/cars', {
            cookie: renter
        }), request('/api/admin/stats', {
            cookie: renter
        }),
        request('/api/me/bookings', {
            cookie: owner
        }), request('/api/me/favorites', {
            cookie: owner
        }), post('/api/favorites/1', {}, owner), post('/api/bookings', {
            carId: 3, ...d, deliveryMethod: 'PICKUP'
        }, owner), request('/api/admin/stats', {
            cookie: owner
        }),
        request('/api/me/bookings', {
            cookie: admin
        }), request('/api/me/favorites', {
            cookie: admin
        }), post('/api/favorites/1', {}, admin), post('/api/bookings', {
            carId: 3, ...d, deliveryMethod: 'PICKUP'
        }, admin), request('/api/owner/cars', {
            cookie: admin
        })
    ];
    const responses = await Promise.all(attempts);
    for (const [i, result] of responses.entries())
        assert.equal(result.status, 403, `Forbidden cross-role attempt ${i}`);
    assert.equal((await post('/api/owner/onboard', {}, renter)).status, 400);
    const created = await post('/api/auth/register', {
        fullName: 'New Owner', email: 'new-owner@example.test', phone: '0900000023', password: 'OwnerPass88', accountType: 'RENTER'
    });
    assert.equal(created.body.user.role, 'RENTER');
    const enrolled = await post('/api/owner/onboard', {fullName:'New Owner',phone:'0900000023',city:'Hà Nội',acceptTerms:true}, created.cookie);
    assert.equal(enrolled.status,201);
    created.body.user = enrolled.body.user;
    assert.equal(created.status, 201);
    assert.equal(created.body.user.role, 'OWNER');
    assert.equal(created.body.user.verified, false);
    const car = {
        brand: 'Toyota', model: 'Raize', year: 2024, seats: 5, category: 'SUV', transmission: 'Tự động', fuel: 'Xăng', city: 'Hà Nội', location: 'Hoàng Mai, Hà Nội', priceDay: 900000, weekendPrice: 1000000, deposit: 2000000, kmLimit: 300, deliveryFee: 90000, insuranceExpiry: '2028-12-31', inspectionExpiry: '2028-12-31'
    };
    assert.equal((await post('/api/owner/cars', car, created.cookie)).status, 403);
    assert.equal((await post(`/api/admin/users/${created.body.user.id}/verification`, {
        verified: true
    }, admin)).status, 200);
    const added = await post('/api/owner/cars', car, created.cookie);
    assert.equal(added.status, 201);
    assert.equal(added.body.car.status, 'PENDING');
    assert.equal((await post('/api/owner/onboard', {}, created.cookie)).status, 200);
});
test('Rebook cancelled rental creates a fresh reservation and keeps original cancellation', async () => {
    const renter = await login('renter@demo.test'), owner = await login('owner2@demo.test'), admin = await login('admin@drivelux.local');
    const d = dates(12000, 25);
    const first = await post('/api/bookings', {
        carId: 3, ...d, deliveryMethod: 'DELIVERY'
    }, renter);
    assert.equal(first.status, 201);
    const id = first.body.booking.id;
    assert.equal((await post(`/api/bookings/${id}/rebook`, {
        ...d
    }, renter)).status, 409);
    assert.equal((await post(`/api/bookings/${id}/cancel`, {
        reason: 'Thay đổi kế hoạch'
    }, renter)).status, 200);
    assert.equal((await post(`/api/bookings/${id}/rebook`, {
        ...d
    }, owner)).status, 403);
    assert.equal((await post(`/api/bookings/${id}/rebook`, {
        ...d
    }, admin)).status, 403);
    assert.equal((await post('/api/admin/settings', {
        serviceFeePercent: 12
    }, admin)).status, 200);
    const replacement = await post(`/api/bookings/${id}/rebook`, {
        startAt: d.startAt, endAt: d.endAt, deliveryMethod: 'DELIVERY'
    }, renter);
    assert.equal(replacement.status, 201);
    assert.notEqual(replacement.body.booking.id, id);
    assert.equal(replacement.body.booking.rebook_of, id);
    assert.equal(replacement.body.booking.car.id, 3);
    assert.equal(replacement.body.booking.service_fee, Math.round(replacement.body.booking.base_price * .12));
    assert.equal(replacement.body.booking.status, 'PENDING_PAYMENT');
    const original = await request(`/api/bookings/${id}`, {
        cookie: renter
    });
    assert.equal(original.body.booking.status, 'CANCELLED');
    assert.equal((await post(`/api/bookings/${id}/rebook`, {
        ...d, deliveryMethod: 'DELIVERY'
    }, renter)).status, 409);
    const originalDifferentUser = await login('new-renter@example.test', 'StrongPass99');
    assert.equal((await post(`/api/bookings/${id}/rebook`, {
        ...d, deliveryMethod: 'DELIVERY'
    }, originalDifferentUser)).status, 403);
});
test('Every role manages its own profile without gaining other role privileges', async () => {
    assert.equal((await post('/api/me/profile', {
        fullName: 'Anonymous', phone: '0900111222'
    })).status, 401);
    for (const [email, role] of [
        [
            'renter@demo.test', 'RENTER'
        ], [
            'owner@demo.test', 'OWNER'
        ], [
            'admin@drivelux.local', 'ADMIN'
        ]
    ]) {
        const cookie = await login(email);
        const original = (await request('/api/auth/me', {
            cookie
        })).body.user;
        const anotherCookie = await login(email === 'renter@demo.test' ? 'owner@demo.test' : 'renter@demo.test');
        const another = (await request('/api/auth/me', {
            cookie: anotherCookie
        })).body.user;
        const malicious = {
            fullName: `Profile ${role}`, phone: '0987654321', id: another.id, userId: another.id, email: 'hijacked@example.test', role: 'ADMIN', isOwner: true, is_owner: 1, verified: false
        };
        const updated = await post('/api/me/profile', malicious, cookie);
        assert.equal(updated.status, 200);
        assert.equal(updated.body.user.id, original.id);
        assert.equal(updated.body.user.role, role);
        assert.equal(updated.body.user.email, email);
        assert.equal(updated.body.user.verified, original.verified);
        assert.equal(updated.body.user.fullName, `Profile ${role}`);
        assert.equal(updated.body.user.phone, '0987654321');
        const saved = (await request('/api/auth/me', {
            cookie
        })).body.user;
        assert.equal(saved.fullName, `Profile ${role}`);
        assert.equal(saved.phone, '0987654321');
        const untouched = (await request('/api/auth/me', {
            cookie: anotherCookie
        })).body.user;
        assert.deepEqual(untouched, another);
        assert.equal((await post('/api/me/profile', {
            fullName: 'X', phone: ''
        }, cookie)).status, 400);
        assert.equal((await request('/api/me/bookings', {
            cookie
        })).status, role === 'RENTER' ? 200 : 403);
        assert.equal((await request('/api/owner/cars', {
            cookie
        })).status, role === 'OWNER' ? 200 : 403);
        assert.equal((await request('/api/admin/stats', {
            cookie
        })).status, role === 'ADMIN' ? 200 : 403);
        assert.equal((await post('/api/me/profile', {
            fullName: original.fullName, phone: original.phone
        }, cookie)).status, 200);
    }
});
test('Every role can change its own password and previous sessions are revoked', async () => {
    for (const email of [
        'renter@demo.test', 'owner@demo.test', 'admin@drivelux.local'
    ]) {
        const cookie = await login(email), newPassword = 'UpdatedPass@2026';
        assert.equal((await post('/api/me/password', {
            currentPassword: 'WrongPass123', newPassword
        }, cookie)).status, 403);
        assert.equal((await post('/api/me/password', {
            currentPassword: 'Admin@123456', newPassword
        }, cookie)).status, 200);
        assert.equal((await request('/api/auth/me', {
            cookie
        })).body.user, null);
        assert.equal((await post('/api/auth/login', {
            email, password: 'Admin@123456'
        })).status, 401);
        const renewed = await login(email, newPassword);
        assert.equal((await post('/api/me/password', {
            currentPassword: newPassword, newPassword: 'Admin@123456'
        }, renewed)).status, 200);
    }
});
test('Vehicle galleries serve distinct bundled photos with consistent covers across APIs', async () => {
    for (const [id, count] of [
        [
            1, 3
        ], [
            2, 2
        ], [
            3, 3
        ]
    ]) {
        const detail = await request(`/api/cars/${id}`);
        assert.equal(detail.status, 200);
        const car = detail.body.car;
        assert.equal(car.images.length, count);
        assert.equal(new Set(car.images.map(i => i.url)).size, count);
        assert.equal(car.image, car.images[0].url);
        assert.equal(new Set(car.images.map(i => i.caption)).size, count);
        const contents = [];
        for (const image of car.images) {
            assert.ok(image.url.startsWith('/picture/cars/'));
            const result = await fetch(base + image.url);
            assert.equal(result.status, 200);
            assert.equal(result.headers.get('content-type'), 'image/webp');
            const bytes = Buffer.from(await result.arrayBuffer());
            assert.ok(bytes.length > 10000);
            assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
            contents.push(bytes);
        }
        for (let i = 0; i < contents.length; i++)
            for (let j = i + 1; j < contents.length; j++)
                assert.equal(contents[i].equals(contents[j]), false);
        const inventory = (await request('/api/cars?limit=48')).body.cars.find(c => c.id === id);
        assert.equal(inventory.image, car.image);
        assert.deepEqual(inventory.images, car.images);
    }
    const other = (await request('/api/cars/4')).body.car;
    assert.equal(other.images.length, 3);
    assert.equal(other.images[0].url, '/picture/cars/mercedes-c200/three-quarter.webp');
    const owner = await login('owner@demo.test');
    const fleet = (await request('/api/owner/cars', {
        cookie: owner
    })).body.cars.find(c => c.id === 1);
    assert.equal(fleet.images.length, 3);
    assert.equal(fleet.image, fleet.images[0].url);
});
test('Gallery migration preserves legacy business records and customized vehicle photos', () => {
    const path = join(temp, 'migration.sqlite');
    let legacy = createDatabase(path);
    legacy.exec('DROP TABLE car_images; DROP TABLE schema_migrations;');
    legacy.prepare('UPDATE cars SET image=? WHERE id=1').run('/picture/placeholders/car-1.svg');
    legacy.prepare('UPDATE cars SET image=? WHERE id=2').run('/picture/placeholders/car-2.svg');
    legacy.prepare('UPDATE cars SET image=? WHERE id=3').run('/assets/cars/custom-owner-photo.webp');
    legacy.prepare('UPDATE users SET full_name=? WHERE id=3').run('Existing Customer');
    legacy.prepare('UPDATE settings SET value=? WHERE key=?').run('9', 'serviceFeePercent');
    legacy.prepare('INSERT INTO favorites(user_id,car_id) VALUES(3,1)').run();
    const d = dates(40000, 24);
    legacy.prepare(`INSERT INTO bookings(reference,car_id,renter_id,start_at,end_at,status,rental_days,base_price,service_fee,insurance_fee,delivery_fee,deposit,total_amount,delivery_method)
 VALUES('LEGACY-BOOKING',1,3,?,?,'CANCELLED',1,1000000,50000,100000,0,3000000,4150000,'PICKUP')`).run(d.startAt, d.endAt);
    const previous = legacy.prepare('SELECT * FROM bookings').all();
    legacy.close();
    let migrated = createDatabase(path);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS n FROM car_images WHERE car_id=1').get().n, 3);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS n FROM car_images WHERE car_id=2').get().n, 2);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS n FROM car_images WHERE car_id=3').get().n, 0);
    assert.equal(migrated.prepare('SELECT image FROM cars WHERE id=3').get().image, '/assets/cars/custom-owner-photo.webp');
    assert.equal(migrated.prepare('SELECT full_name FROM users WHERE id=3').get().full_name, 'Existing Customer');
    assert.equal(migrated.prepare('SELECT value FROM settings WHERE key=?').get('serviceFeePercent').value, '9');
    assert.equal(migrated.prepare('SELECT COUNT(*) AS n FROM favorites').get().n, 1);
    assert.deepEqual(migrated.prepare('SELECT * FROM bookings').all(), previous);
    const imageCount = migrated.prepare('SELECT COUNT(*) AS n FROM car_images').get().n;
    migrated.prepare('UPDATE car_images SET caption=? WHERE car_id=1 AND sort_order=0').run('Owner custom caption');
    migrated.close();
    migrated = createDatabase(path);
    assert.equal(migrated.prepare('SELECT COUNT(*) AS n FROM car_images').get().n, imageCount);
    assert.equal(migrated.prepare('SELECT caption FROM car_images WHERE car_id=1 AND sort_order=0').get().caption, 'Owner custom caption');
    assert.equal(migrated.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get().n, 5);
    migrated.close();
});
