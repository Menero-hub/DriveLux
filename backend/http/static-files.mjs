import { fail } from './response.mjs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { frontendDir, htmlEntry } from '../config/paths.mjs';
import { legacyAssetPaths } from '../media/asset-paths.mjs';
const mime = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon'
};
export async function serveStatic(req, res, url) {
    if (![
        'GET', 'HEAD'
    ].includes(req.method))
        fail(405, 'Phương thức không được hỗ trợ');
    let pathname;
    try {
        pathname = decodeURIComponent(url.pathname);
    }
    catch {
        fail(400, 'Đường dẫn không hợp lệ');
    }
    if (pathname.split('/').some(segment => segment.startsWith('.'))) fail(404, 'Không tìm thấy tệp');
    if (pathname.includes('..') || pathname.includes('\\') || pathname.includes('\0'))
        fail(403, 'Đường dẫn không hợp lệ');
    const aliases = {
        '/app.js': '/js/main.js', '/style.css': '/css/main.css', '/index.html': '/html/index.html', ...legacyAssetPaths
    };
    if (aliases[pathname]) {
        res.writeHead(308, { Location: aliases[pathname] + url.search, 'Cache-Control': 'no-cache' });
        res.end();
        return;
    }
    let filepath;
    if (/^\/(html|css|js|picture)\//.test(pathname)) {
        filepath = resolve(frontendDir, pathname.replace(/^\/+/, '')).normalize();
        if (!filepath.startsWith(frontendDir + sep))
            fail(403, 'Đường dẫn không hợp lệ');
        try {
            if (!(await stat(filepath)).isFile())
                fail(404, 'Không tìm thấy tệp');
        }
        catch (e) {
            if (e.status)
                throw e;
            fail(404, 'Không tìm thấy tệp');
        }
    }
    else {
        if (extname(pathname) || /^\/(backend|data|docs|scripts|tests)(?:\/|$)/.test(pathname))
            fail(404, 'Không tìm thấy tệp');
        filepath = htmlEntry;
    }
    const buffer = await readFile(filepath);
    res.writeHead(200, {
        'Content-Type': mime[extname(filepath)] || 'application/octet-stream', 'Cache-Control': /\.(html|js|css)$/.test(filepath) ? 'no-cache' : 'public, max-age=3600'
    });
    res.end(req.method === 'HEAD' ? undefined : buffer);
}
