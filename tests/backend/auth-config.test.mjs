import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
async function availablePort() {
    const probe = createServer();
    await new Promise((resolvePort, reject) => { probe.once('error', reject); probe.listen(0, '127.0.0.1', resolvePort); });
    const port = probe.address().port;
    await new Promise((done, reject) => probe.close(error => error ? reject(error) : done()));
    return port;
}
async function withServer(environment, check) {
    const folder = mkdtempSync(join(tmpdir(), 'drivelux-auth-config-'));
    const database = join(folder, 'test.sqlite');
    const port = await availablePort();
    const child = spawn(process.execPath, [
        'backend/server.mjs'
    ], {
        cwd: resolve(import.meta.dirname, '../..'),
        env: {
            ...process.env, NODE_ENV: 'test', PORT: String(port), DB_PATH: database, ENABLE_DEMO_PAYMENTS: 'true', ENABLE_DEMO_LOGIN: 'true', ENABLE_DEMO_ADMIN_REGISTRATION: 'true', ...environment
        },
        stdio: [
            'ignore', 'pipe', 'pipe'
        ]
    });
    const exited = once(child, 'exit');
    let trace = '';
    child.stderr.on('data', data => trace += data.toString());
    const request = async (path, { method = 'GET', json, cookie } = {}) => {
        const response = await fetch(`http://127.0.0.1:${port}${path}`, {
            method, headers: {
                ...(json ? {
                    'Content-Type': 'application/json'
                } : {}), ...(cookie ? {
                    Cookie: cookie
                } : {})
            }, body: json ? JSON.stringify(json) : undefined
        });
        return {
            status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0]
        };
    };
    try {
        let ready = false;
        for (let attempt = 0; attempt < 100; attempt++) {
            if (child.exitCode !== null)
                throw new Error(`Server exited: ${trace}`);
            try {
                if ((await request('/api/health')).status === 200) {
                    ready = true;
                    break;
                }
            }
            catch { }
            await new Promise(done => setTimeout(done, 50));
        }
        assert.equal(ready, true, trace);
        await check(request, database);
    }
    finally {
        child.kill('SIGTERM');
        await exited;
        rmSync(folder, {
            recursive: true, force: true
        });
    }
}
const registration = (accountType, email) => ({
    fullName: 'Registered ' + accountType, email, phone: '0987000011', password: 'AccountPass@2026', accountType
});
test('Local registration and separate owner enrollment preserve exclusive active modes and self-profiles', async () => {
    await withServer({}, async (request, database) => {
        const meta = (await request('/api/meta')).body;
        assert.equal(meta.demoLogin, false);
        assert.equal(meta.demoAdminRegistration, false);
        for (const accountType of [
            'RENTER', 'OWNER'
        ]) {
            const json = registration(accountType, `${accountType.toLowerCase()}-new@example.test`);
            const registered = await request('/api/auth/register', {
                method: 'POST', json: {...json, accountType:accountType==='OWNER'?'RENTER':accountType}
            });
            assert.equal(registered.status, 201);
            if(accountType==='OWNER') {
                const enrollment=await request('/api/owner/onboard',{method:'POST',cookie:registered.cookie,json:{fullName:json.fullName,phone:json.phone,city:'Hà Nội',acceptTerms:true}});
                assert.equal(enrollment.status,201);registered.body=enrollment.body;
            }
            assert.equal(registered.body.user.role, accountType);
            assert.equal(registered.body.user.isOwner, accountType === 'OWNER');
            assert.ok(registered.cookie);
            const cookie = registered.cookie;
            const edited = await request('/api/me/profile', {
                method: 'POST', cookie, json: {
                    fullName: 'Updated ' + accountType, phone: '0987654321', role: 'ADMIN', accountType: 'ADMIN', isOwner: true
                }
            });
            assert.equal(edited.status, 200);
            assert.equal(edited.body.user.role, accountType);
            const current = await request('/api/auth/me', {
                cookie
            });
            assert.equal(current.body.user.fullName, 'Updated ' + accountType);
            assert.equal(current.body.user.phone, '0987654321');
            for (const [path, role] of [
                [
                    '/api/admin/users', 'ADMIN'
                ], [
                    '/api/owner/cars', 'OWNER'
                ], [
                    '/api/me/bookings', 'RENTER'
                ]
            ]) {
                assert.equal((await request(path, {
                    cookie
                })).status, accountType === role ? 200 : 403, `${accountType} -> ${path}`);
            }
            const authenticated = await request('/api/auth/login', {
                method: 'POST', json: {
                    email: json.email, password: json.password
                }
            });
            assert.equal(authenticated.status, 200);
            assert.equal(authenticated.body.user.role, accountType);
            assert.equal((await request('/api/auth/register', {
                method: 'POST', json
            })).status, 409);
        }
        for (const accountType of [
            'STAFF', 'SUPERADMIN', 'admin', 'ADMIN,OWNER', null, {}, [
                'ADMIN'
            ]
        ]) {
            assert.equal((await request('/api/auth/register', {
                method: 'POST', json: registration(accountType, 'invalid@example.test')
            })).status, 400);
        }
        const db = new DatabaseSync(database);
        try {
            const admin = db.prepare('SELECT * FROM users WHERE role=?').get('ADMIN');
            assert.equal(admin.email, 'admin@drivelux.local');
            assert.equal(admin.is_owner, 0);
            assert.notEqual(admin.password_hash, 'Admin@123456');
            assert.equal(db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='ADMIN'").get().n, 1);
        }
        finally {
            db.close();
        }
    });
});
test('Fresh database contains only the default admin and eight starter vehicles; payment settings do not enable demo access', async () => {
    await withServer({ENABLE_DEMO_PAYMENTS: 'false'}, async (request, database) => {
        const meta = (await request('/api/meta')).body;
        assert.equal(meta.demoPayments, false);
        assert.equal(meta.demoLogin, false);
        assert.equal(meta.demoAdminRegistration, false);
        const db = new DatabaseSync(database);
        try {
            assert.deepEqual(db.prepare('SELECT email FROM users').all().map(row => row.email), ['admin@drivelux.local']);
            assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cars').get().n, 8);
            assert.equal(db.prepare("SELECT COUNT(*) AS n FROM cars c JOIN users u ON u.id=c.owner_id WHERE u.role='ADMIN' AND c.status='APPROVED'").get().n, 8);
            assert.equal(db.prepare('SELECT COUNT(*) AS n FROM car_images').get().n, 23);
            assert.equal(db.prepare('SELECT COUNT(*) AS n FROM car_airports').get().n, 10);
        } finally { db.close(); }
        for (const email of ['owner@demo.test', 'owner2@demo.test', 'renter@demo.test']) {
            assert.equal((await request('/api/auth/login', {method:'POST',json:{email,password:'Demo@12345'}})).status,401);
        }
        const login = await request('/api/auth/login', {method:'POST',json:{email:'admin@drivelux.local',password:'Admin@123456'}});
        assert.equal(login.status,200);
        assert.equal(login.body.user.role,'ADMIN');
        for (const phone of [undefined, '', '   ', 'abc', '123']) {
            const result = await request('/api/auth/register',{method:'POST',json:{fullName:'New Customer',email:'new@example.test',password:'AccountPass@2026',phone}});
            assert.equal(result.status,400);
        }
        const valid = await request('/api/auth/register',{method:'POST',json:{fullName:'New Customer',email:'new@example.test',password:'AccountPass@2026',phone:'0987654321',isOwner:true}});
        assert.equal(valid.status,201);
        assert.equal(valid.body.user.role,'RENTER');
        for (const fields of [{accountType:'ADMIN'},{role:'ADMIN'}]) {
            assert.equal((await request('/api/auth/register',{method:'POST',json:{...registration('RENTER','blocked2@example.test'),...fields}})).status,403);
        }
    });
});
test('Disabling local admin signup blocks crafted API requests without altering existing accounts', async () => {
    await withServer({
        ENABLE_DEMO_LOGIN: 'false', ENABLE_DEMO_ADMIN_REGISTRATION: 'false'
    }, async (request) => {
        const meta = (await request('/api/meta')).body;
        assert.equal(meta.demoLogin, false);
        assert.equal(meta.demoAdminRegistration, false);
        assert.equal(meta.demoPayments, true);
        const blocked = await request('/api/auth/register', {
            method: 'POST', json: registration('ADMIN', 'blocked@example.test')
        });
        assert.equal(blocked.status, 403);
        assert.equal((await request('/api/auth/login', {
            method: 'POST', json: {
                email: 'blocked@example.test', password: 'AccountPass@2026'
            }
        })).status, 401);
        assert.equal((await request('/api/auth/register', {
            method: 'POST', json: registration('RENTER', 'renter-signup@example.test')
        })).status, 201);
        assert.equal((await request('/api/auth/register', {
            method: 'POST', json: registration('OWNER', 'owner-signup@example.test')
        })).status, 400);
        assert.equal((await request('/api/auth/login', {
            method: 'POST', json: {
                email: 'admin@drivelux.local', password: 'Admin@123456'
            }
        })).status, 200);
    });
});
test('Production always disables demo login and public administrator signup even when flags are true', async () => {
    await withServer({
        NODE_ENV: 'production', REGISTER_VERIFICATION: 'off', ADMIN_EMAIL: 'secure-admin@example.test', ADMIN_PASSWORD: 'ProductionTest@2026'
    }, async (request, database) => {
        const meta = (await request('/api/meta')).body;
        assert.equal(meta.demoLogin, false);
        assert.equal(meta.demoAdminRegistration, false);
        assert.equal(meta.demoPayments, false);
        assert.equal((await request('/api/auth/register', {
            method: 'POST', json: registration('ADMIN', 'public-admin@example.test')
        })).status, 403);
        assert.equal((await request('/api/auth/register', {
            method: 'POST', json: registration('RENTER', 'customer@example.test')
        })).status, 201);
        assert.equal((await request('/api/auth/register', {
            method: 'POST', json: registration('OWNER', 'owner@example.test')
        })).status, 400);
        assert.equal((await request('/api/auth/login', {
            method: 'POST', json: {
                email: 'admin@drivelux.local', password: 'Admin@123456'
            }
        })).status, 401);
        const db = new DatabaseSync(database);
        try {
            assert.equal(db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='ADMIN'").get().n, 1);
            assert.equal(db.prepare('SELECT email FROM users WHERE role=?').get('ADMIN').email, 'secure-admin@example.test');
            assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cars').get().n, 0);
            assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users WHERE email=?').get('public-admin@example.test').n, 0);
        }
        finally {
            db.close();
        }
    });
});

test('Registered renter can rent an admin-owned starter car through approval, payment and handover', async () => {
    await withServer({}, async (request) => {
        const post = (path, json, cookie) => request(path, {method:'POST',json,cookie});
        const admin = await post('/api/auth/login',{email:'admin@drivelux.local',password:'Admin@123456'});
        const renter = await post('/api/auth/register', registration('RENTER','starter-renter@example.test'));
        assert.equal((await post(`/api/admin/users/${renter.body.user.id}/verification`,{verified:true},admin.cookie)).status,200);
        const startAt = new Date(Date.now()+60*60*1000).toISOString();
        const endAt = new Date(Date.parse(startAt)+24*60*60*1000).toISOString();
        const created = await post('/api/bookings',{carId:2,startAt,endAt,deliveryMethod:'PICKUP'},renter.cookie);
        assert.equal(created.status,201,JSON.stringify(created.body));
        assert.equal(created.body.booking.status,'PENDING_OWNER');
        const base = `/api/bookings/${created.body.booking.id}`;
        assert.equal((await post(base+'/owner-decision',{decision:'ACCEPT'},renter.cookie)).status,403);
        assert.equal((await post(base+'/owner-decision',{decision:'ACCEPT'},admin.cookie)).body.booking.status,'PENDING_PAYMENT');
        assert.equal((await post(base+'/pay-demo',{},renter.cookie)).body.booking.status,'CONFIRMED');
        const pickup = {type:'PICKUP',mileage:1000,fuel:80,licenseChecked:true};
        assert.equal((await post(base+'/inspection',pickup,admin.cookie)).status,200);
        assert.equal((await post(base+'/inspection',pickup,renter.cookie)).body.booking.status,'ACTIVE');
        const returned = {type:'RETURN',mileage:1050,fuel:80};
        assert.equal((await post(base+'/inspection',returned,admin.cookie)).status,200);
        assert.equal((await post(base+'/inspection',returned,renter.cookie)).body.booking.status,'COMPLETED');
    });
});
