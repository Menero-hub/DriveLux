import tls from 'node:tls';
import { isIP } from 'node:net';
// Minimal SMTP client over implicit TLS (port 465), enough to send one message through Gmail.
// Gmail needs 2-Step Verification and an App Password (not the normal Gmail password).
const config = () => ({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    user: process.env.GMAIL_USER || process.env.SMTP_USER || '',
    pass: String(process.env.GMAIL_APP_PASSWORD || process.env.SMTP_PASS || '').replace(/\s+/g, ''),
    from: process.env.MAIL_FROM || '',
    rejectUnauthorized: process.env.SMTP_TLS_INSECURE !== 'true'
});
export const emailConfigured = () => { const c = config(); return !!(c.user && c.pass); };
const b64 = value => Buffer.from(value, 'utf8').toString('base64');
const wrap = text => text.replace(/.{1,76}/g, '$&\r\n');
function message({ from, to, subject, text, html }) {
    const boundary = 'dlx' + Math.random().toString(16).slice(2);
    return [
        `From: ${from}`, `To: <${to}>`, `Subject: =?UTF-8?B?${b64(subject)}?=`, `Date: ${new Date().toUTCString()}`,
        `Message-ID: <${Date.now()}.${Math.random().toString(16).slice(2)}@drivelux>`, 'MIME-Version: 1.0',
        `Content-Type: multipart/alternative; boundary="${boundary}"`, '',
        `--${boundary}`, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(text)),
        `--${boundary}`, 'Content-Type: text/html; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap(b64(html)),
        `--${boundary}--`, ''
    ].join('\r\n');
}
export function sendEmail({ to, subject, text, html }) {
    const c = config();
    if (!c.user || !c.pass) return Promise.reject(new Error('Email chưa được cấu hình'));
    const from = c.from || `DriveLux <${c.user}>`;
    const address = (from.match(/<([^>]+)>/) || [null, from])[1];
    const steps = [
        [null, 220], [`EHLO drivelux.local`, 250], ['AUTH LOGIN', 334], [b64(c.user), 334], [b64(c.pass), 235],
        [`MAIL FROM:<${address}>`, 250], [`RCPT TO:<${to}>`, 250], ['DATA', 354],
        [message({ from, to, subject, text, html }).replace(/^\./gm, '..') + '\r\n.', 250], ['QUIT', 221]
    ];
    return new Promise((resolve, reject) => {
        const socket = tls.connect({ host: c.host, port: c.port, ...(isIP(c.host) ? {} : { servername: c.host }), rejectUnauthorized: c.rejectUnauthorized });
        let buffer = '', index = 0, settled = false;
        const finish = error => {
            if (settled) return;
            settled = true;
            socket.destroy();
            error ? reject(error) : resolve(true);
        };
        socket.setTimeout(15000, () => finish(new Error('Hết thời gian kết nối máy chủ email')));
        socket.on('error', finish);
        socket.on('data', chunk => {
            buffer += chunk.toString('utf8');
            // A reply is complete when its last line has a space after the code ("250 OK", not "250-...").
            const lines = buffer.split('\r\n').filter(Boolean);
            const last = lines[lines.length - 1];
            if (!buffer.endsWith('\r\n') || !/^\d{3} /.test(last || '')) return;
            buffer = '';
            const code = Number(last.slice(0, 3)), [, expected] = steps[index];
            if (code !== expected) {
                const hint = code === 535 ? ' (sai GMAIL_USER hoặc App Password)' : '';
                return finish(new Error(`SMTP ${code}${hint}: ${last.slice(4, 200)}`));
            }
            index += 1;
            if (index >= steps.length) return finish();
            socket.write(steps[index][0] + '\r\n');
        });
    });
}
