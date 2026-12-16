import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { one, run, transaction } from '../../database/connection.mjs';
import { fail } from '../../http/response.mjs';
import { emailConfigured, sendEmail } from './smtp.mjs';
import { relayConfigured, relaySendOtp, relayVerifyOtp } from './gmail-relay.mjs';

const CODE_MINUTES = 10, RESEND_SECONDS = 60, MAX_ATTEMPTS = 5;

// Enabled by default. REGISTER_VERIFICATION=off creates accounts immediately (used by non-verification test suites).
export const verificationEnabled = () => process.env.REGISTER_VERIFICATION ? process.env.REGISTER_VERIFICATION !== 'off' : process.env.NODE_ENV !== 'test';

const code = () => String(randomInt(0, 1000000)).padStart(6, '0');
const hash = (id, value) => createHash('sha256').update(`${id}:${value}`).digest('hex');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const maskEmail = email => email.replace(/^(.)(.*)(.@.*)$/, (_, a, middle, b) => a + '*'.repeat(Math.min(6, Math.max(2, middle.length))) + b);

function emailContent(name, value) {
    const text = `Xin chào ${name},\n\nMã xác minh tài khoản DriveLux của bạn là: ${value}\nMã có hiệu lực trong ${CODE_MINUTES} phút. Không chia sẻ mã này cho bất kỳ ai.\n\nNếu bạn không đăng ký DriveLux, hãy bỏ qua email này.`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#17201e"><h2 style="margin:0 0 12px">Xác minh tài khoản DriveLux</h2><p>Xin chào ${name.replace(/[<>&"]/g, '')},</p><p>Mã xác minh của bạn là:</p><p style="font-size:32px;font-weight:700;letter-spacing:8px;background:#f5f1e8;padding:14px 20px;border-radius:10px;text-align:center">${value}</p><p>Mã có hiệu lực trong ${CODE_MINUTES} phút. Không chia sẻ mã này cho bất kỳ ai.</p><p style="color:#778;font-size:12px">Nếu bạn không đăng ký DriveLux, hãy bỏ qua email này.</p></div>`;
    return { subject: `${value} là mã xác minh DriveLux của bạn`, text, html };
}

async function deliverEmailOtp(id, email, fullName) {
    if (relayConfigured()) {
        try {
            const remoteToken = await relaySendOtp({ email, fullName });
            return { codeHash: '', remoteToken };
        } catch (error) {
            console.error('Gmail relay verification failed:', error.message);
            fail(502, 'Không gửi được email xác minh. Kiểm tra lại địa chỉ email hoặc thử lại sau.');
        }
    }
    if (emailConfigured()) {
        const emailCode = code();
        try {
            await sendEmail({ to: email, ...emailContent(fullName, emailCode) });
            return { codeHash: hash(id, emailCode), remoteToken: '' };
        } catch (error) {
            console.error('Gmail SMTP verification failed:', error.message);
            fail(502, 'Không gửi được email xác minh. Kiểm tra lại địa chỉ email hoặc thử lại sau.');
        }
    }
    fail(503, 'Hệ thống chưa cấu hình gửi email xác minh');
}

function publicPending(record) {
    return {
        pending: true,
        verificationId: record.id,
        email: maskEmail(record.email),
        expiresInMinutes: CODE_MINUTES,
        resendIn: RESEND_SECONDS
    };
}

export async function startRegistration({ fullName, email, phone, passwordHash }) {
    const now = Date.now(), id = randomBytes(16).toString('hex');
    const { codeHash, remoteToken } = await deliverEmailOtp(id, email, fullName);
    run('DELETE FROM pending_registrations WHERE expires_at<? OR email=?', now, email);
    run(`INSERT INTO pending_registrations(id,full_name,email,phone,password_hash,email_code_hash,remote_token,expires_at,last_sent_at,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?)`, id, fullName, email, phone, passwordHash, codeHash, remoteToken, now + CODE_MINUTES * 60000, now, now);
    return publicPending(one('SELECT * FROM pending_registrations WHERE id=?', id));
}

function pending(id) {
    const record = /^[0-9a-f]{32}$/.test(String(id || '')) ? one('SELECT * FROM pending_registrations WHERE id=?', id) : null;
    if (!record || record.expires_at < Date.now()) fail(410, 'Mã xác minh đã hết hạn, vui lòng đăng ký lại');
    return record;
}

export async function resendCodes(id) {
    const record = pending(id), wait = Math.ceil((record.last_sent_at + RESEND_SECONDS * 1000 - Date.now()) / 1000);
    if (wait > 0) fail(429, `Vui lòng đợi ${wait} giây trước khi gửi lại mã`);
    const { codeHash, remoteToken } = await deliverEmailOtp(id, record.email, record.full_name);
    const now = Date.now();
    run('UPDATE pending_registrations SET email_code_hash=?,remote_token=?,attempts=0,expires_at=?,last_sent_at=? WHERE id=?', codeHash, remoteToken, now + CODE_MINUTES * 60000, now, id);
    return publicPending(record);
}

export async function completeRegistration({ verificationId, emailCode }) {
    const record = pending(verificationId);
    if (record.attempts >= MAX_ATTEMPTS) {
        run('DELETE FROM pending_registrations WHERE id=?', record.id);
        fail(429, 'Nhập sai quá nhiều lần, vui lòng đăng ký lại');
    }
    const submitted = String(emailCode || '').trim();
    let emailOk = false;
    if (record.remote_token) {
        let result;
        try {
            result = await relayVerifyOtp({ email: record.email, token: record.remote_token, code: submitted });
        } catch (error) {
            console.error('Gmail relay verify error:', error.message);
            fail(502, 'Không gửi được email xác minh. Kiểm tra lại địa chỉ email hoặc thử lại sau.');
        }
        if (result?.expired) {
            run('DELETE FROM pending_registrations WHERE id=?', record.id);
            fail(410, 'Mã xác minh đã hết hạn, vui lòng đăng ký lại');
        }
        emailOk = Boolean(result?.ok && result?.verified);
    } else {
        emailOk = Boolean(record.email_code_hash) && same(hash(record.id, submitted), record.email_code_hash);
    }

    if (!emailOk) {
        run('UPDATE pending_registrations SET attempts=attempts+1 WHERE id=?', record.id);
        const left = MAX_ATTEMPTS - record.attempts - 1;
        fail(400, `Mã email chưa đúng (còn ${left} lần thử)`);
    }

    return transaction(() => {
        if (one('SELECT id FROM users WHERE email=?', record.email)) fail(409, 'Email này đã được sử dụng');
        const now = new Date().toISOString();
        const id = run('INSERT INTO users(full_name,email,phone,password_hash,role,is_owner,email_verified_at) VALUES(?,?,?,?,?,?,?)',
            record.full_name, record.email, record.phone, record.password_hash, 'USER', 0, now).lastInsertRowid;
        run('DELETE FROM pending_registrations WHERE id=?', record.id);
        return one('SELECT * FROM users WHERE id=?', id);
    });
}
