import { prepareFixture } from '../fixtures/database.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import http from 'node:http';
import tls from 'node:tls';
import { DatabaseSync } from 'node:sqlite';

const directory = mkdtempSync(join(tmpdir(), 'drivelux-verify-'));
const file = join(directory, 'test.sqlite');
let base, server, relayServer;
const relayIssued = new Map();
const sentEmails = [];

async function request(path, { cookie, method = 'GET', data } = {}) {
    const response = await fetch(base + path, {
        method,
        headers: { ...(cookie ? { Cookie: cookie } : {}), ...(data ? { 'Content-Type': 'application/json' } : {}) },
        body: data ? JSON.stringify(data) : undefined
    });
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] };
}
const post = (path, data, cookie) => request(path, { method: 'POST', data, cookie });
const freePort = () => new Promise(done => { const probe = createServer(); probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => done(p)); }); });

before(async () => {
    relayServer = http.createServer(async (req, res) => {
        let raw = '';
        for await (const c of req) raw += c;
        const body = JSON.parse(raw || '{}');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (body.action === 'send') {
            const otp = String(Math.floor(100000 + Math.random() * 900000));
            const token = 'tok_' + Math.random().toString(36).slice(2) + Date.now();
            relayIssued.set(token, { email: body.email, code: otp });
            sentEmails.push({ email: body.email, fullName: body.fullName, code: otp, token });
            res.end(JSON.stringify({ ok: true, token }));
            return;
        }
        if (body.action === 'verify') {
            const entry = relayIssued.get(body.token);
            if (!entry) {
                res.end(JSON.stringify({ ok: true, verified: false, expired: true }));
                return;
            }
            const matched = entry.email === body.email && entry.code === String(body.code || '').trim();
            if (matched) relayIssued.delete(body.token);
            res.end(JSON.stringify({ ok: true, verified: matched }));
            return;
        }
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: 'Unsupported action' }));
    });
    const relayPort = await new Promise(done => relayServer.listen(0, '127.0.0.1', () => done(relayServer.address().port)));
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    prepareFixture(file);
    const env = {
        ...process.env,
        DB_PATH: file,
        PORT: String(port),
        NODE_ENV: 'test',
        REGISTER_VERIFICATION: 'on',
        GMAIL_VERIFIER_URL: `http://127.0.0.1:${relayPort}/exec`
    };
    for (const key of ['GMAIL_USER', 'GMAIL_APP_PASSWORD', 'SMTP_USER', 'SMTP_PASS']) delete env[key];
    server = spawn(process.execPath, ['backend/server.mjs'], { cwd: resolve(import.meta.dirname, '../..'), env, stdio: ['ignore', 'ignore', 'pipe'] });
    for (let n = 0; n < 80; n++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 60)); }
});

after(async () => {
    if (server && server.exitCode === null) {
        server.kill();
        await new Promise(r => server.once('exit', r));
    }
    relayServer?.close();
    rmSync(directory, { recursive: true, force: true });
});

test('Sign-up sends real Gmail verification code (no SMS, no screen demoCodes) and creates account only when verified', async () => {
    const account = { fullName: 'Lê Thu Hà', email: 'thuha@example.test', phone: '0912345678', password: 'Matkhau2026' };
    const started = await post('/api/auth/register', account);
    assert.equal(started.status, 202);
    assert.equal(started.cookie, undefined);
    assert.equal(started.body.pending, true);
    assert.equal(started.body.email, 't***a@example.test');
    assert.equal(started.body.phone, undefined);
    assert.equal(started.body.demoCodes, undefined);
    assert.equal((await post('/api/auth/login', { email: account.email, password: account.password })).status, 401);

    const delivered = sentEmails.findLast(item => item.email === account.email);
    assert.ok(delivered && /^\d{6}$/.test(delivered.code));

    const { verificationId } = started.body;
    const wrongCode = delivered.code === '000000' ? '111111' : '000000';
    const wrong = await post('/api/auth/register/verify', { verificationId, emailCode: wrongCode });
    assert.equal(wrong.status, 400);
    assert.match(wrong.body.error, /Mã email chưa đúng \(còn 4 lần thử\)/);
    assert.equal((await post('/api/auth/register/resend', { verificationId })).status, 429);

    const done = await post('/api/auth/register/verify', { verificationId, emailCode: delivered.code });
    assert.equal(done.status, 201);
    assert.equal(done.body.user.email, account.email);
    assert.ok(done.cookie);
    assert.equal((await post('/api/auth/register/verify', { verificationId, emailCode: delivered.code })).status, 410);

    const db = new DatabaseSync(file);
    try {
        const user = db.prepare('SELECT email_verified_at FROM users WHERE email=?').get(account.email);
        assert.ok(user.email_verified_at);
        assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pending_registrations').get().n, 0);
    } finally { db.close(); }
    assert.equal((await post('/api/auth/register', account)).status, 409);
});

test('Five wrong Gmail OTP attempts cancel the pending sign-up', async () => {
    const email = 'thusai@example.test';
    const { body } = await post('/api/auth/register', { fullName: 'Thử Sai', email, phone: '0987000111', password: 'Matkhau2026' });
    const delivered = sentEmails.findLast(item => item.email === email);
    const bad = delivered.code === '123456' ? '654321' : '123456';
    for (let i = 0; i < 5; i++) {
        assert.equal((await post('/api/auth/register/verify', { verificationId: body.verificationId, emailCode: bad })).status, 400);
    }
    assert.equal((await post('/api/auth/register/verify', { verificationId: body.verificationId, emailCode: delivered.code })).status, 429);
});

test('Gmail SMTP client authenticates and sends a UTF-8 message', async () => {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-keyout', join(directory, 'key.pem'), '-out', join(directory, 'cert.pem')], { stdio: 'ignore' });
    const received = [];
    const smtp = tls.createServer({ key: readFileSync(join(directory, 'key.pem')), cert: readFileSync(join(directory, 'cert.pem')) }, socket => {
        let data = false, body = '', step = 0;
        socket.write('220 fake ESMTP\r\n');
        socket.on('data', chunk => {
            for (const line of chunk.toString().split('\r\n').filter((l, i, a) => i < a.length - 1 || l)) {
                if (data) {
                    if (line === '.') { data = false; received.push(body); socket.write('250 queued\r\n'); } else body += line + '\n';
                    continue;
                }
                received.push(line);
                step += 1;
                if (line.startsWith('EHLO')) socket.write('250-fake\r\n250 AUTH LOGIN\r\n');
                else if (line === 'AUTH LOGIN') socket.write('334 VXNlcm5hbWU6\r\n');
                else if (step === 3) socket.write('334 UGFzc3dvcmQ6\r\n');
                else if (step === 4) socket.write(Buffer.from(line, 'base64').toString() === 'abcdabcdabcdabcd' ? '235 ok\r\n' : '535 bad\r\n');
                else if (line === 'DATA') { data = true; socket.write('354 go\r\n'); }
                else if (line === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); }
                else socket.write('250 ok\r\n');
            }
        });
    });
    const port = await new Promise(done => smtp.listen(0, '127.0.0.1', () => done(smtp.address().port)));
    Object.assign(process.env, { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(port), SMTP_TLS_INSECURE: 'true', GMAIL_USER: 'drivelux.demo@gmail.com', GMAIL_APP_PASSWORD: 'abcd abcd abcd abcd' });
    const { sendEmail } = await import('../../backend/modules/verification/smtp.mjs');
    try {
        await sendEmail({ to: 'khach@example.test', subject: '123456 là mã xác minh', text: 'Mã: 123456', html: '<b>123456</b>' });
        assert.ok(received.includes('MAIL FROM:<drivelux.demo@gmail.com>'));
        assert.ok(received.includes('RCPT TO:<khach@example.test>'));
        const message = received.find(item => item.includes('Subject:'));
        assert.ok(message.includes(`=?UTF-8?B?${Buffer.from('123456 là mã xác minh').toString('base64')}?=`));
        process.env.GMAIL_APP_PASSWORD = 'wrong';
        await assert.rejects(sendEmail({ to: 'khach@example.test', subject: 's', text: 't', html: 'h' }), /535.*App Password/);
    } finally {
        smtp.close();
        for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_TLS_INSECURE', 'GMAIL_USER', 'GMAIL_APP_PASSWORD']) delete process.env[key];
    }
});
