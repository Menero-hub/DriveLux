import { prepareFixture } from '../fixtures/database.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';

const directory = mkdtempSync(join(tmpdir(), 'drivelux-support-'));
const file = join(directory, 'test.sqlite');
let base, server;
async function request(path, { cookie, method = 'GET', data } = {}) {
    const response = await fetch(base + path, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) }, body: data ? JSON.stringify(data) : undefined });
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
const post = (path, data, cookie) => request(path, { method: 'POST', data, cookie });
const login = async email => (await post('/api/auth/login', { email, password: 'Admin@123456' })).cookie;
before(async () => {
    const port = await new Promise(done => { const probe = createServer(); probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => done(p)); }); });
    base = `http://127.0.0.1:${port}`;
    prepareFixture(file);
    const env = { ...process.env, DB_PATH: file, PORT: String(port), NODE_ENV: 'test' };
    for (const key of ['PAYMENT_BANK_NAME', 'PAYMENT_BANK_ACCOUNT', 'PAYMENT_BANK_HOLDER']) delete env[key];
    server = spawn(process.execPath, ['backend/server.mjs'], { cwd: resolve(import.meta.dirname, '../..'), env, stdio: ['ignore', 'ignore', 'pipe'] });
    for (let n = 0; n < 80; n++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 60)); }
});
after(async () => { if (server && server.exitCode === null) { server.kill(); await new Promise(r => server.once('exit', r)); } rmSync(directory, { recursive: true, force: true }); });

test('Default bank transfer account is the MBBank VietQR account and its QR image ships with the site', async () => {
    const admin = await login('admin@drivelux.local');
    const { body } = await request('/api/admin/payment-settings', { cookie: admin });
    assert.deepEqual([body.bank.bankName, body.bank.accountNumber, body.bank.accountHolder, body.bank.configured], ['MBBank', '0710002190806', 'NGUYEN TIEN DAT', true]);
    assert.ok(existsSync(resolve(import.meta.dirname, '../../frontend/picture/payments/mb-vietqr.webp')));
    assert.equal((await fetch(base + '/picture/payments/mb-vietqr.png')).headers.get('content-type'), 'image/png');
});

test('Guests get instant FAQ answers without storing anything', async () => {
    const reply = await post('/api/support/messages', { text: 'Hủy chuyến & hoàn tiền' });
    assert.equal(reply.status, 200);
    assert.equal(reply.body.guest, true);
    assert.match(reply.body.messages[1].body, /72 giờ/);
    const human = await post('/api/support/messages', { text: 'Gặp nhân viên tư vấn' });
    assert.match(human.body.messages[1].body, /đăng nhập/);
    assert.equal((await post('/api/support/messages', { text: '   ' })).status, 400);
    assert.equal((await post('/api/support/messages', { text: 'x'.repeat(1001) })).status, 400);
});

test('Customer and staff chat: messages are stored, staff replies show as unread, and only admins see the inbox', async () => {
    const renter = await login('renter@demo.test'), admin = await login('admin@drivelux.local'), owner = await login('owner@demo.test');
    const faq = await post('/api/support/messages', { text: 'Giấy tờ cần chuẩn bị' }, renter);
    assert.equal(faq.status, 201);
    assert.deepEqual(faq.body.messages.map(m => m.sender), ['USER', 'BOT']);
    const question = await post('/api/support/messages', { text: 'Xe có ghế trẻ em không ạ?' }, renter);
    assert.deepEqual(question.body.messages.map(m => m.sender), ['USER', 'BOT']);
    const again = await post('/api/support/messages', { text: 'Mình cần gấp nhé' }, renter);
    assert.deepEqual(again.body.messages.map(m => m.sender), ['USER']);
    assert.equal((await request('/api/admin/support', { cookie: owner })).status, 403);
    const inbox = await request('/api/admin/support', { cookie: admin });
    const conversation = inbox.body.conversations.find(c => c.email === 'renter@demo.test');
    assert.equal(conversation.unread, 3);
    const thread = await request(`/api/admin/support/${conversation.id}`, { cookie: admin });
    assert.equal(thread.body.messages.length, 5);
    assert.equal((await request('/api/admin/support', { cookie: admin })).body.conversations.find(c => c.id === conversation.id).unread, 0);
    assert.equal((await post(`/api/admin/support/${conversation.id}`, { text: 'Dạ có ạ, phụ thu 50.000đ/ngày.' }, admin)).status, 201);
    assert.equal((await request('/api/support/unread', { cookie: renter })).body.unread, 1);
    const history = await request('/api/support/messages', { cookie: renter });
    assert.equal(history.body.messages.at(-1).sender, 'STAFF');
    assert.equal((await request('/api/support/unread', { cookie: renter })).body.unread, 0);
    const newer = await request(`/api/support/messages?after=${history.body.messages.at(-2).id}`, { cookie: renter });
    assert.equal(newer.body.messages.length, 1);
    assert.equal((await post('/api/support/messages', { text: 'hi' }, admin)).status, 400);
    assert.deepEqual((await request('/api/support/messages', { cookie: owner })).body.messages, []);
});
