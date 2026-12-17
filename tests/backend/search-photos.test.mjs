import { prepareFixture } from '../fixtures/database.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';

const directory = mkdtempSync(join(tmpdir(), 'drivelux-search-photos-'));
const file = join(directory, 'test.sqlite');
let base, server, ownerCookie, adminCookie;

async function request(path, { cookie, method = 'GET', data } = {}) {
    const response = await fetch(base + path, {
        method,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
        body: data ? JSON.stringify(data) : undefined
    });
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
const post = (path, data, cookie) => request(path, { method: 'POST', data, cookie });
const login = async email => (await post('/api/auth/login', { email, password: 'Admin@123456' })).cookie;

before(async () => {
    const port = await new Promise(done => { const probe = createServer(); probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => done(p)); }); });
    base = `http://127.0.0.1:${port}`;
    prepareFixture(file);
    server = spawn(process.execPath, ['backend/server.mjs'], {
        cwd: resolve(import.meta.dirname, '../..'),
        env: { ...process.env, DB_PATH: file, PORT: String(port), NODE_ENV: 'test' },
        stdio: ['ignore', 'ignore', 'pipe']
    });
    for (let n = 0; n < 80; n++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 60)); }
    ownerCookie = await login('owner@demo.test');
    adminCookie = await login('admin@drivelux.local');
});

after(async () => {
    if (server && server.exitCode === null) {
        server.kill();
        await new Promise(r => server.once('exit', r));
    }
    rmSync(directory, { recursive: true, force: true });
});

test('Smart vehicle search matches full brand+model, compact codes (cx5, vf8, c200) and accent-free Vietnamese', async () => {
    for (const [query, expectedBrandOrModel] of [
        ['Mazda CX-5', 'CX-5'],
        ['cx5', 'CX-5'],
        ['vf8', 'VF 8'],
        ['VinFast VF 8', 'VF 8'],
        ['mercedes c200', 'C 200'],
        ['Toyota Corolla Cross', 'Corolla Cross'],
        ['xe dien', 'VF 8'],
        ['7 cho', '7']
    ]) {
        const { status, body } = await request('/api/cars?q=' + encodeURIComponent(query));
        assert.equal(status, 200);
        assert.ok(body.cars.length >= 1, `Expected at least 1 car for query "${query}"`);
        if (expectedBrandOrModel === '7') {
            assert.ok(body.cars.some(c => c.seats >= 7));
        } else {
            assert.ok(body.cars.some(c => `${c.brand} ${c.model}`.includes(expectedBrandOrModel)), `Missing ${expectedBrandOrModel} for "${query}"`);
        }
    }
});

test('Verified car owner can upload and update multiple real car photos (data:image/webp)', async () => {
    const sampleWebp1 = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const sampleWebp2 = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    const created = await post('/api/owner/cars', {
        brand: 'Lexus',
        model: 'RX 350',
        year: 2025,
        seats: 5,
        category: 'Hạng sang',
        transmission: 'Tự động',
        fuel: 'Hybrid',
        city: 'Hà Nội',
        location: 'Tây Hồ, Hà Nội',
        priceDay: 2200000,
        weekendPrice: 2500000,
        deposit: 10000000,
        kmLimit: 300,
        deliveryFee: 150000,
        insuranceExpiry: '2029-12-31',
        inspectionExpiry: '2029-12-31',
        description: 'Xe chính chủ kèm ảnh thực tế',
        images: [sampleWebp1, sampleWebp2]
    }, ownerCookie);

    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.car.image, sampleWebp1);
    assert.equal(created.body.car.images.length, 2);
    assert.equal(created.body.car.images[1].url, sampleWebp2);

    // Owner swaps photo order via /api/owner/cars/:id/photos
    const updated = await post(`/api/owner/cars/${created.body.car.id}/photos`, {
        images: [sampleWebp2]
    }, ownerCookie);
    assert.equal(updated.status, 200);
    assert.equal(updated.body.car.image, sampleWebp2);
    assert.equal(updated.body.car.images.length, 1);

    // Approve car as admin and confirm it is searchable via smart search ("lexus rx350")
    const approved = await post(`/api/admin/cars/${created.body.car.id}/decision`, { decision: 'APPROVE' }, adminCookie);
    assert.equal(approved.status, 200);
    const searchRes = await request('/api/cars?q=' + encodeURIComponent('lexus rx350'));
    assert.equal(searchRes.status, 200);
    assert.ok(searchRes.body.cars.some(c => c.id === created.body.car.id && c.image === sampleWebp2));
});
