import http from 'node:http';
import { fail, send } from './http/response.mjs';
import { api } from './http/router.mjs';
import { serveStatic } from './http/static-files.mjs';
import { cleanupExpired } from './jobs/expire-reservations.mjs';
import { demoPayments, port } from './config/runtime.mjs';
const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: https://images.unsplash.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'");
    try {
        const origin = req.headers.origin;
        if (origin && req.method !== 'GET' && req.method !== 'HEAD') {
            let parsed;
            try {
                parsed = new URL(origin);
            }
            catch {
                fail(403, 'Nguồn yêu cầu không hợp lệ');
            }
            // Behind a tunnel or reverse proxy (Cloudflare Tunnel, ngrok, Caddy) the public name may arrive in X-Forwarded-Host.
            const hosts = [req.headers.host, ...String(req.headers['x-forwarded-host'] || '').split(',')].map(value => String(value || '').trim().toLowerCase()).filter(Boolean);
            if (!hosts.includes(parsed.host.toLowerCase()))
                fail(403, 'Nguồn yêu cầu không hợp lệ');
        }
        const url = new URL(req.url, 'http://localhost');
        if (url.pathname.startsWith('/api/'))
            return await api(req, res, url);
        await serveStatic(req, res, url);
    }
    catch (e) {
        const status = e.status || ((e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT_TRIGGER') ? 409 : 500);
        if (status >= 500)
            console.error('Request error:', e);
        send(res, status, {
            error: status === 500 ? 'Lỗi hệ thống, vui lòng thử lại' : e.message
        });
    }
});
setInterval(cleanupExpired, 60000).unref();
server.listen(port, '0.0.0.0', () => console.log(`DriveLux running at http://localhost:${port} (${demoPayments ? 'demo payments enabled' : 'no demo payments'})`));
