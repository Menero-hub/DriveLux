import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, '_site');
const rawBase = (process.env.PAGES_BASE_PATH ?? '/').trim();
const configuredBase = (rawBase === '/' || rawBase === '') ? '' : ('/' + rawBase.replace(/^\/+|\/+$/g, ''));
const customDomain = (process.env.PAGES_CUSTOM_DOMAIN ?? 'drivelux.ap.vn').trim();
const gmailVerifierUrl = (process.env.GMAIL_VERIFIER_URL ?? '').trim();

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// 1. Copy static frontend assets
for (const folder of ['css', 'html', 'js', 'picture']) {
    cpSync(join(root, 'frontend', folder), join(outDir, folder), { recursive: true });
}
writeFileSync(join(outDir, '.nojekyll'), '');
if (customDomain) writeFileSync(join(outDir, 'CNAME'), customDomain + '\n', 'utf8');

// 2. Download sql.js WebAssembly runtime into _site/vendor (self-contained, zero external CDN needed at runtime)
const vendorDir = join(outDir, 'vendor');
mkdirSync(vendorDir, { recursive: true });
const sqlJsBase = 'https://cdn.jsdelivr.net/npm/sql.js@1.12.0/dist';
for (const asset of ['sql-wasm.js', 'sql-wasm.wasm']) {
    const res = await fetch(`${sqlJsBase}/${asset}`);
    if (!res.ok) throw new Error(`Failed to download ${asset}: HTTP ${res.status}`);
    writeFileSync(join(vendorDir, asset), Buffer.from(await res.arrayBuffer()));
}

// 3. Copy backend modules into _site/backend-runtime as browser ES modules (.js)
const backendSrc = join(root, 'backend');
const backendOut = join(outDir, 'backend-runtime');

function copyBackendDir(srcDir, dstDir) {
    mkdirSync(dstDir, { recursive: true });
    for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
        const srcPath = join(srcDir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'schema') continue;
            copyBackendDir(srcPath, join(dstDir, entry.name));
            continue;
        }
        if (entry.name === 'server.mjs' || entry.name === 'static-files.mjs') continue;
        if (extname(entry.name) !== '.mjs') continue;
        const dstName = entry.name.replace(/\.mjs$/, '.js');
        let code = readFileSync(srcPath, 'utf8');
        code = code.replace(/(from\s+['"])(\.[^'"]+?)\.mjs(['"])/g, '$1$2.js$3');
        code = code.replace(/(import\s*\(\s*['"])(\.[^'"]+?)\.mjs(['"]\s*\))/g, '$1$2.js$3');
        writeFileSync(join(dstDir, dstName), code, 'utf8');
    }
}
copyBackendDir(backendSrc, backendOut);

// Rewrite 'node:crypto' imports across _site/backend-runtime to point to vendor-crypto.js
function rewriteCryptoImports(dir, depth = 0) {
    const prefix = depth === 0 ? './' : '../'.repeat(depth);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
            rewriteCryptoImports(full, depth + 1);
        } else if (entry.name.endsWith('.js')) {
            const content = readFileSync(full, 'utf8');
            if (content.includes('node:crypto')) {
                writeFileSync(full, content.replace(/['"]node:crypto['"]/g, `'${prefix}vendor-crypto.js'`), 'utf8');
            }
        }
    }
}
rewriteCryptoImports(backendOut, 0);

// 4. Write synchronous browser crypto shim (FIPS 180-4 SHA-256 + randomBytes + randomInt + scryptSync + timingSafeEqual)
const vendorCryptoCode = `
const K = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,05b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
]);
`.replace('05b9cca4f', '0x5b9cca4f') + `
const rotr = (x, n) => (x >>> n) | (x << (32 - n));
const enc = new TextEncoder();

function toHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function attachBufHelpers(u8) {
  u8.toString = function (encoding = 'utf8') {
    if (encoding === 'hex') return toHex(this);
    return new TextDecoder().decode(this);
  };
  return u8;
}

export function sha256Bytes(inputBytes) {
  const len = inputBytes.length;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const padLen = ((len + 9 + 63) & ~63);
  const msg = new Uint8Array(padLen);
  msg.set(inputBytes);
  msg[len] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(padLen - 8, bitLenHi, false);
  view.setUint32(padLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((v, i) => ov.setUint32(i * 4, v, false));
  return attachBufHelpers(out);
}

export function createHash(alg) {
  if (alg !== 'sha256') throw new Error('Unsupported hash: ' + alg);
  let chunks = [];
  return {
    update(data) {
      chunks.push(typeof data === 'string' ? enc.encode(data) : new Uint8Array(data));
      return this;
    },
    digest(encoding) {
      const total = chunks.reduce((s, c) => s + c.length, 0);
      const merged = new Uint8Array(total);
      let pos = 0;
      for (const c of chunks) { merged.set(c, pos); pos += c.length; }
      const digest = sha256Bytes(merged);
      return encoding === 'hex' ? toHex(digest) : digest;
    }
  };
}

export function randomBytes(size) {
  const bytes = new Uint8Array(size);
  globalThis.crypto.getRandomValues(bytes);
  return attachBufHelpers(bytes);
}

export function randomInt(min, max) {
  const range = max - min;
  if (range <= 0) return min;
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return min + (arr[0] % range);
}

export function scryptSync(password, salt, keylen = 64) {
  let state = enc.encode(String(salt) + ':' + String(password));
  for (let i = 0; i < 1024; i++) {
    const next = new Uint8Array(state.length + 4);
    next.set(state);
    next[state.length] = (i >>> 24) & 0xff;
    next[state.length + 1] = (i >>> 16) & 0xff;
    next[state.length + 2] = (i >>> 8) & 0xff;
    next[state.length + 3] = i & 0xff;
    state = sha256Bytes(next);
  }
  const out = new Uint8Array(keylen);
  let filled = 0, counter = 0;
  while (filled < keylen) {
    const blockInput = new Uint8Array(state.length + 1);
    blockInput.set(state);
    blockInput[state.length] = counter++;
    const block = sha256Bytes(blockInput);
    const take = Math.min(block.length, keylen - filled);
    out.set(block.subarray(0, take), filled);
    filled += take;
  }
  return attachBufHelpers(out);
}

export function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ^ b[i]);
  return diff === 0;
}
`;
writeFileSync(join(backendOut, 'vendor-crypto.js'), vendorCryptoCode.trimStart(), 'utf8');

// Self-test SHA-256 implementation against Node's native crypto.createHash('sha256')
const cryptoMod = await import(new URL(`file:///${join(backendOut, 'vendor-crypto.js').replace(/\\/g, '/')}`).href);
for (const sample of ['', 'abc', 'drivelux-session-token-check-1234567890'.repeat(3)]) {
    const expected = createHash('sha256').update(sample).digest('hex');
    const actual = cryptoMod.createHash('sha256').update(sample).digest('hex');
    if (actual !== expected) throw new Error(`SHA-256 self-test failed for "${sample}": ${actual} !== ${expected}`);
}

// 5. Write browser-compatible paths.js, response.js, verification/smtp.js stub, and SQLite-WASM database/index.js
writeFileSync(join(backendOut, 'config', 'paths.js'), `export const databasePath = ':memory:';\n`, 'utf8');
if (existsSync(join(backendOut, 'modules', 'verification'))) {
    writeFileSync(
        join(backendOut, 'modules', 'verification', 'smtp.js'),
        `export const emailConfigured = () => false;\nexport async function sendEmail() { throw new Error('Browser runtime uses GMAIL_VERIFIER_URL'); }\n`,
        'utf8'
    );
}

writeFileSync(join(backendOut, 'http', 'response.js'), `
export class HttpError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, msg) => { throw new HttpError(status, msg); };
export const send = (res, status, data) => {
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'
    });
    res.end(JSON.stringify(data));
    return true;
};
export async function body(req) {
    const raw = typeof req._bodyText === 'string' ? req._bodyText : '';
    if (raw.length > 1500000) fail(413, 'Dữ liệu quá lớn');
    try {
        return JSON.parse(raw || '{}');
    } catch {
        fail(400, 'JSON không hợp lệ');
    }
}
`.trimStart(), 'utf8');

const schemaFiles = [
    '01-accounts.sql', '02-vehicles.sql', '03-bookings.sql', '04-payments.sql',
    '05-handover.sql', '06-favorites-reviews.sql', '07-audit.sql',
    '08-availability-triggers.sql', '09-support.sql', '10-registration.sql'
];
const schemas = schemaFiles.map(name => readFileSync(join(backendSrc, 'database', 'schema', name), 'utf8'));

const wasmDbImports = [
    ['{ seedStarterCatalog }', './seeds/catalog.js'],
    ['{ migrateCheckout }', './migrations/06-checkout.js'],
    ['{ migrateVerification }', './migrations/07-verification.js'],
    ['{ migrateOwnerAirports }', './migrations/05-owner-airports.js'],
    ['{ migrateRebooking }', './migrations/01-rebooking.js'],
    ['{ seedDatabase }', './seeds/index.js'],
    ['{ migrateVehicleGalleries }', './migrations/02-existing-galleries.js'],
    ['{ migrateAssetPaths }', './migrations/03-asset-paths.js'],
    ['{ migrateAdditionalGalleries }', './migrations/04-additional-galleries.js']
].map(([sym, mod]) => `import ${sym} ` + `from '${mod}';`).join('\n');

writeFileSync(join(backendOut, 'database', 'index.js'), wasmDbImports + '\n' + `

const SCHEMAS = ${JSON.stringify(schemas)};

function mapSqlError(err) {
    const msg = String(err?.message || err || '');
    if (/UNIQUE constraint failed/i.test(msg)) err.code = 'SQLITE_CONSTRAINT_UNIQUE';
    else if (/constraint failed|ABORT|overlap|trùng lịch|không khả dụng/i.test(msg)) err.code = 'SQLITE_CONSTRAINT_TRIGGER';
    return err;
}

class WasmDatabaseSync {
    constructor(sqlDb) {
        this._db = sqlDb;
        this._txDepth = 0;
        this._dirty = false;
        this._opLog = null;
    }
    replaceSqlDb(newSqlDb) {
        const prev = this._db;
        this._db = newSqlDb;
        this._txDepth = 0;
        this._dirty = false;
        this._db.run('PRAGMA foreign_keys = ON;');
        try { prev?.close(); } catch {}
    }
    exportBytes() {
        const bytes = this._db.export();
        // sql.js export() re-opens the underlying sqlite3 handle, resetting connection pragmas
        this._db.run('PRAGMA foreign_keys = ON;');
        this._dirty = false;
        return bytes;
    }
    replayOps(ops) {
        for (const op of ops) {
            if (op.type === 'exec') this.exec(op.sql);
            else if (op.type === 'run') this.prepare(op.query).run(...op.args);
        }
    }
    exec(sql) {
        const trimmed = sql.trim().toUpperCase();
        const isBegin = /^BEGIN\\b/.test(trimmed);
        const isCommit = /^(COMMIT|END)\\b/.test(trimmed);
        const isRollback = /^ROLLBACK\\b/.test(trimmed);
        const isPragma = /^PRAGMA\\b/.test(trimmed);
        try {
            this._db.run(sql);
            if (isBegin) this._txDepth++;
            else if (isCommit) this._txDepth = Math.max(0, this._txDepth - 1);
            else if (isRollback) this._txDepth = 0;
            else if (!isPragma) {
                if (this._opLog) this._opLog.push({ type: 'exec', sql });
                if (this._db.getRowsModified() > 0 || /^(CREATE|ALTER|DROP|INSERT)\\b/.test(trimmed)) {
                    this._dirty = true;
                }
            }
        } catch (err) {
            if (isRollback) this._txDepth = 0;
            throw mapSqlError(err);
        }
    }
    prepare(query) {
        const self = this;
        const norm = args => args.map(v => v === undefined ? null : v);
        return {
            get(...args) {
                let stmt;
                try {
                    stmt = self._db.prepare(query);
                    if (args.length) stmt.bind(norm(args));
                    return stmt.step() ? stmt.getAsObject() : undefined;
                } catch (err) {
                    throw mapSqlError(err);
                } finally {
                    stmt?.free();
                }
            },
            all(...args) {
                let stmt;
                try {
                    stmt = self._db.prepare(query);
                    if (args.length) stmt.bind(norm(args));
                    const rows = [];
                    while (stmt.step()) rows.push(stmt.getAsObject());
                    return rows;
                } catch (err) {
                    throw mapSqlError(err);
                } finally {
                    stmt?.free();
                }
            },
            run(...args) {
                try {
                    const bound = norm(args);
                    self._db.run(query, bound);
                    const changes = self._db.getRowsModified();
                    const res = self._db.exec('SELECT last_insert_rowid()');
                    const lastInsertRowid = Number(res?.[0]?.values?.[0]?.[0] ?? 0);
                    if (changes > 0) {
                        self._dirty = true;
                        if (self._opLog) self._opLog.push({ type: 'run', query, args: bound });
                    }
                    return { changes, lastInsertRowid };
                } catch (err) {
                    throw mapSqlError(err);
                }
            }
        };
    }
}

export function upgradeAndSeedDatabase(db, { initialize } = {}) {
    db.exec('PRAGMA foreign_keys = ON;');
    for (const ddl of SCHEMAS) db.exec(ddl);
    migrateRebooking(db);
    if (initialize) initialize(db);
    seedDatabase(db);
    migrateVehicleGalleries(db);
    migrateAssetPaths(db);
    migrateAdditionalGalleries(db);
    migrateOwnerAirports(db);
    migrateCheckout(db);
    migrateVerification(db);
    seedStarterCatalog(db);
    db._dirty = false;
    return db;
}

export function createDatabase(_file, { initialize } = {}) {
    const ctx = globalThis.__DRIVELUX_WASM_CTX__;
    if (!ctx) throw new Error('SQLite WASM runtime not initialized');
    const sqlDb = ctx.savedBytes ? new ctx.SQL.Database(ctx.savedBytes) : new ctx.SQL.Database();
    const db = new WasmDatabaseSync(sqlDb);
    upgradeAndSeedDatabase(db, { initialize });
    globalThis.__DRIVELUX_WASM_DB__ = db;
    return db;
}
`.trimStart(), 'utf8');

// 6. Adapt subpath routing in _site/js and CSS background URL when hosted under a project subpath
function patchFrontendForBasePath() {
    const navFile = join(outDir, 'js', 'core', 'navigation.js');
    const navOriginal = readFileSync(navFile, 'utf8');
    const navPatched = navOriginal.replace(
        /if\s*\(location\.pathname\s*\+\s*location\.search\s*!==\s*path\)\s*history\.pushState\(null,\s*'',\s*path\);/,
        `const target = globalThis.__withBase ? globalThis.__withBase(path) : path;\n    if (location.pathname + location.search !== target)\n        history.pushState(null, '', target);`
    );
    if (navPatched === navOriginal) throw new Error('Failed to patch navigation.js');
    writeFileSync(navFile, navPatched, 'utf8');

    const routerFile = join(outDir, 'js', 'core', 'router.js');
    writeFileSync(routerFile, readFileSync(routerFile, 'utf8')
        .replace(`const path = location.pathname;`, `const path = globalThis.__appPathname ? globalThis.__appPathname() : location.pathname;`), 'utf8');

    const navActionFile = join(outDir, 'js', 'events', 'actions', 'navigation.js');
    writeFileSync(navActionFile, readFileSync(navActionFile, 'utf8')
        .replaceAll(`location.pathname`, `(globalThis.__appPathname ? globalThis.__appPathname() : location.pathname)`), 'utf8');

    const authFormFile = join(outDir, 'js', 'events', 'forms', 'auth.js');
    writeFileSync(authFormFile, readFileSync(authFormFile, 'utf8')
        .replaceAll(`location.pathname`, `(globalThis.__appPathname ? globalThis.__appPathname() : location.pathname)`), 'utf8');

    const shareFile = join(outDir, 'js', 'pages', 'share', 'index.js');
    writeFileSync(shareFile, readFileSync(shareFile, 'utf8')
        .replaceAll(`location.pathname`, `(globalThis.__appPathname ? globalThis.__appPathname() : location.pathname)`), 'utf8');

    const eventsFile = join(outDir, 'js', 'events', 'index.js');
    writeFileSync(eventsFile, readFileSync(eventsFile, 'utf8')
        .replace(
            `navigate(u.pathname + u.search + u.hash);`,
            `navigate((globalThis.__stripBase ? globalThis.__stripBase(u.pathname) : u.pathname) + u.search + u.hash);`
        ), 'utf8');

    const heroCss = join(outDir, 'css', 'pages', 'home-hero.css');
    if (existsSync(heroCss)) {
        writeFileSync(heroCss, readFileSync(heroCss, 'utf8')
            .replace(`url('/picture/branding/hero.webp')`, `url('../../picture/branding/hero.webp')`), 'utf8');
    }

    if (configuredBase) {
        const rewritePicturePaths = dir => {
            for (const entry of readdirSync(dir, { withFileTypes: true })) {
                const full = join(dir, entry.name);
                if (entry.isDirectory()) {
                    rewritePicturePaths(full);
                } else if (['.js', '.html', '.css'].includes(extname(entry.name))) {
                    const text = readFileSync(full, 'utf8');
                    const updated = text
                        .replace(/(["'`])\/picture\//g, `$1${configuredBase}/picture/`)
                        .replace(/url\(\/picture\//g, `url(${configuredBase}/picture/`);
                    if (updated !== text) writeFileSync(full, updated, 'utf8');
                }
            }
        };
        for (const folder of ['js', 'html', 'css', 'backend-runtime']) {
            rewritePicturePaths(join(outDir, folder));
        }
    }
}
patchFrontendForBasePath();

// 7. Write pages-boot.js (Centralized Cloud SQLite Sync + Multi-Tab Sync + IndexedDB cache + SQLite WASM)
const bootCode = `
const CONFIGURED_BASE = ${JSON.stringify(configuredBase)};
const BASE_PATH = (CONFIGURED_BASE && (location.pathname === CONFIGURED_BASE || location.pathname.startsWith(CONFIGURED_BASE + '/')))
  ? CONFIGURED_BASE
  : '';
const CLOUD_SYNC_URL = ${JSON.stringify(gmailVerifierUrl)};

globalThis.__BASE_PATH__ = BASE_PATH;
globalThis.__stripBase = function stripBase(p) {
  if (!p) return '/';
  if (!BASE_PATH) return p;
  if (p === BASE_PATH) return '/';
  if (p.startsWith(BASE_PATH + '/')) return p.slice(BASE_PATH.length) || '/';
  if (p.startsWith(BASE_PATH + '?') || p.startsWith(BASE_PATH + '#')) return '/' + p.slice(BASE_PATH.length);
  return p;
};
globalThis.__appPathname = () => globalThis.__stripBase(location.pathname);
globalThis.__withBase = function withBase(p) {
  const clean = globalThis.__stripBase(p);
  if (!BASE_PATH) return clean;
  return clean === '/' ? BASE_PATH + '/' : BASE_PATH + clean;
};

globalThis.process = {
  env: {
    NODE_ENV: 'development',
    ENABLE_DEMO_PAYMENTS: 'false',
    PAYMENT_BANK_NAME: 'MBBank',
    PAYMENT_BANK_ACCOUNT: '0710002190806',
    PAYMENT_BANK_HOLDER: 'NGUYEN TIEN DAT',
    GMAIL_VERIFIER_URL: CLOUD_SYNC_URL
  }
};
globalThis.Buffer = {
  from(input, encoding) {
    if (encoding === 'hex') {
      const clean = String(input);
      const out = new Uint8Array(clean.length / 2);
      for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
      return out;
    }
    return new TextEncoder().encode(String(input));
  }
};

function rewriteNodeAssets(rootNode) {
  if (!BASE_PATH || !rootNode || !rootNode.querySelectorAll) return;
  for (const el of rootNode.querySelectorAll('img[src^="/picture/"], a[href^="/picture/"], a[data-link][href^="/"]')) {
    if (el.tagName === 'IMG') {
      const src = el.getAttribute('src');
      if (src && src.startsWith('/picture/')) el.setAttribute('src', BASE_PATH + src);
    } else if (el.tagName === 'A') {
      const href = el.getAttribute('href');
      if (href && href.startsWith('/picture/')) el.setAttribute('href', BASE_PATH + href);
      else if (href && el.hasAttribute('data-link') && href.startsWith('/') && !href.startsWith(BASE_PATH + '/') && href !== BASE_PATH) {
        el.setAttribute('href', globalThis.__withBase(href));
      }
    }
  }
}
if (BASE_PATH) {
  const obs = new MutationObserver(mutations => {
    for (const m of mutations) {
      if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.nodeType === 1) { rewriteNodeAssets(n.parentElement || n); } });
      else if (m.type === 'attributes' && m.target.nodeType === 1) rewriteNodeAssets(m.target.parentElement || m.target);
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'href'] });
}

const nativeFetch = window.fetch.bind(window);

// Gzip + Base64 compression helpers for fast (~10 KB) Cloud SQLite snapshots
async function compressToBase64(u8) {
  const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'));
  const gz = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (let i = 0; i < gz.length; i += 4096) {
    bin += String.fromCharCode(...gz.subarray(i, i + 4096));
  }
  return btoa(bin);
}

async function decompressFromBase64(b64) {
  const bin = atob(b64);
  const gz = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) gz[i] = bin.charCodeAt(i);
  const stream = new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Local IndexedDB cache (stores { version, bytes } + reads legacy v1 DB if migrating)
const IDB_V2 = 'drivelux_wasm_db_v2';
const IDB_V1_LEGACY = 'drivelux_wasm_db_v1';
const IDB_STORE = 'snapshots';
const IDB_KEY = 'primary';

function openIdb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function loadLocalCache() {
  try {
    const idb = await openIdb(IDB_V2);
    const v2 = await new Promise(resolve => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(IDB_KEY);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => resolve(null);
    });
    if (v2 && v2.bytes) return { version: Number(v2.version || 0), bytes: new Uint8Array(v2.bytes) };
  } catch {}
  try {
    const legacy = await openIdb(IDB_V1_LEGACY);
    const raw = await new Promise(resolve => {
      const tx = legacy.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(IDB_KEY);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => resolve(null);
    });
    if (raw) return { version: 0, bytes: new Uint8Array(raw) };
  } catch {}
  return { version: 0, bytes: null };
}

async function saveLocalCache(version, bytes) {
  try {
    const idb = await openIdb(IDB_V2);
    await new Promise(resolve => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ version, bytes }, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

async function callCloudDb(payload) {
  if (!CLOUD_SYNC_URL) return null;
  try {
    const res = await nativeFetch(CLOUD_SYNC_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// Load sql-wasm.js
await new Promise((resolve, reject) => {
  const s = document.createElement('script');
  s.src = BASE_PATH + '/vendor/sql-wasm.js';
  s.onload = resolve;
  s.onerror = () => reject(new Error('Không tải được SQLite WebAssembly runtime'));
  document.head.appendChild(s);
});

const SQL = await globalThis.initSqlJs({
  locateFile: file => BASE_PATH + '/vendor/' + file
});

// Initial database load: pull centralized Cloud DB first so all browsers/devices share the exact same users & bookings
let cloudVersion = 0;
let lastPullAt = 0;
let tabNeedsPull = false;
let initialBytes = null;
let shouldSeedCloud = false;

const localCached = await loadLocalCache();
const bootPull = await callCloudDb({ action: 'db_pull', sinceVersion: localCached.version > 0 ? localCached.version : -1 });

if (bootPull && bootPull.ok) {
  lastPullAt = Date.now();
  if (bootPull.empty) {
    initialBytes = localCached.bytes;
    cloudVersion = 0;
    shouldSeedCloud = true;
  } else if (bootPull.unchanged && localCached.bytes) {
    initialBytes = localCached.bytes;
    cloudVersion = Number(bootPull.version || localCached.version);
  } else if (bootPull.data) {
    initialBytes = await decompressFromBase64(bootPull.data);
    cloudVersion = Number(bootPull.version || 0);
    await saveLocalCache(cloudVersion, initialBytes);
  }
} else if (localCached.bytes) {
  initialBytes = localCached.bytes;
  cloudVersion = localCached.version;
}

globalThis.__DRIVELUX_WASM_CTX__ = {
  SQL,
  savedBytes: initialBytes
};

const { api: handleApi } = await import(BASE_PATH + '/backend-runtime/http/router.js');
const { upgradeAndSeedDatabase } = await import(BASE_PATH + '/backend-runtime/database/index.js');
const { cleanupExpired } = await import(BASE_PATH + '/backend-runtime/jobs/expire-reservations.js');
const wasmDb = globalThis.__DRIVELUX_WASM_DB__;

const syncChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('drivelux_db_sync_v2') : null;
if (syncChannel) {
  syncChannel.onmessage = event => {
    if (Number(event.data?.version || 0) > cloudVersion) tabNeedsPull = true;
  };
}
window.addEventListener('focus', () => { tabNeedsPull = true; });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tabNeedsPull = true;
});

async function applyRemoteSnapshot(newVersion, b64Data) {
  const bytes = await decompressFromBase64(b64Data);
  wasmDb.replaceSqlDb(new SQL.Database(bytes));
  upgradeAndSeedDatabase(wasmDb);
  cloudVersion = Number(newVersion || 0);
  lastPullAt = Date.now();
  tabNeedsPull = false;
  await saveLocalCache(cloudVersion, bytes);
}

async function ensureLatestDb({ force = false, minAgeMs = 2500 } = {}) {
  // Check same-browser multi-tab IndexedDB first if another tab broadcast an update
  if (tabNeedsPull || force) {
    const cached = await loadLocalCache();
    if (cached.bytes && cached.version > cloudVersion) {
      wasmDb.replaceSqlDb(new SQL.Database(cached.bytes));
      upgradeAndSeedDatabase(wasmDb);
      cloudVersion = cached.version;
    }
  }
  if (!CLOUD_SYNC_URL) {
    tabNeedsPull = false;
    return;
  }
  if (!force && !tabNeedsPull && (Date.now() - lastPullAt < minAgeMs)) return;

  const res = await callCloudDb({ action: 'db_pull', sinceVersion: cloudVersion > 0 ? cloudVersion : -1 });
  if (!res || !res.ok) return;
  lastPullAt = Date.now();
  tabNeedsPull = false;
  if (!res.empty && !res.unchanged && res.data && Number(res.version || 0) !== cloudVersion) {
    await applyRemoteSnapshot(res.version, res.data);
  }
}

async function pushCommittedDb() {
  const bytes = wasmDb.exportBytes();
  if (!CLOUD_SYNC_URL) {
    const nextVer = cloudVersion + 1;
    cloudVersion = nextVer;
    await saveLocalCache(cloudVersion, bytes);
    syncChannel?.postMessage({ version: cloudVersion });
    return { conflict: false };
  }

  const b64 = await compressToBase64(bytes);
  const res = await callCloudDb({ action: 'db_push', baseVersion: cloudVersion, data: b64 });
  if (res && res.ok) {
    cloudVersion = Number(res.version || (cloudVersion + 1));
    lastPullAt = Date.now();
    tabNeedsPull = false;
    await saveLocalCache(cloudVersion, bytes);
    syncChannel?.postMessage({ version: cloudVersion });
    return { conflict: false };
  }
  if (res && res.conflict && res.data) {
    await applyRemoteSnapshot(res.version, res.data);
    return { conflict: true };
  }
  // Network hiccup fallback: still persist locally so current browser never loses data
  await saveLocalCache(cloudVersion, bytes);
  return { conflict: false };
}

if (shouldSeedCloud && CLOUD_SYNC_URL) {
  await pushCommittedDb();
}

// Serialize all in-tab /api/* executions so concurrent Promise.all requests never collide during DB hot-swap
let apiQueue = Promise.resolve();
function runSerialized(task) {
  const next = apiQueue.then(task, task);
  apiQueue = next.catch(() => {});
  return next;
}

setInterval(() => {
  runSerialized(async () => {
    try {
      await ensureLatestDb({ force: false, minAgeMs: 15000 });
      wasmDb._dirty = false;
      wasmDb._opLog = null;
      cleanupExpired();
      if (wasmDb._dirty) await pushCommittedDb();
    } catch {}
  });
}, 60000);

const SID_STORAGE_KEY = 'drivelux_session_sid';

window.fetch = async function patchedFetch(input, init = {}) {
  const rawUrl = typeof input === 'string' ? input : input.url;
  const parsed = new URL(rawUrl, location.origin);

  if (parsed.origin === location.origin) {
    const appPath = globalThis.__stripBase(parsed.pathname);

    if (appPath.startsWith('/api/')) {
      return runSerialized(async () => {
        const method = (init.method || (typeof input === 'object' && input.method) || 'GET').toUpperCase();
        const isMutation = method !== 'GET' && method !== 'HEAD';
        const isFreshRead = appPath.startsWith('/api/admin/') || appPath.startsWith('/api/auth/') || appPath.startsWith('/api/me/') || appPath.startsWith('/api/owner/') || appPath.startsWith('/api/bookings');

        await ensureLatestDb({
          force: isMutation,
          minAgeMs: isFreshRead ? 600 : 3500
        });

        const executeOnce = async () => {
          let sid = '';
          try { sid = localStorage.getItem(SID_STORAGE_KEY) || ''; } catch {}
          const req = {
            method,
            url: appPath + parsed.search,
            headers: {
              host: location.host,
              origin: location.origin,
              cookie: sid ? ('sid=' + sid) : ''
            },
            _bodyText: typeof init.body === 'string' ? init.body : ''
          };

          let status = 200;
          const respHeaders = new Headers({ 'Content-Type': 'application/json; charset=utf-8' });
          let respBody = '{}';
          let pendingSidOp = null;

          const res = {
            setHeader(k, v) {
              if (k.toLowerCase() === 'set-cookie') {
                const m = String(v).match(/sid=([0-9a-f]*)/i);
                if (m && m[1] && !/Max-Age=0/i.test(String(v))) pendingSidOp = { type: 'set', val: m[1] };
                else pendingSidOp = { type: 'remove' };
                return;
              }
              respHeaders.set(k, v);
            },
            writeHead(code, hdrs = {}) {
              status = code;
              for (const [k, v] of Object.entries(hdrs)) this.setHeader(k, v);
            },
            end(payload = '') {
              respBody = String(payload);
            }
          };

          wasmDb._dirty = false;
          wasmDb._opLog = isMutation ? [] : null;
          try {
            await handleApi(req, res, new URL(appPath + parsed.search, 'http://localhost'));
            if (appPath === '/api/meta' && status === 200) {
              const metaObj = JSON.parse(respBody);
              metaObj.publicUrl = location.origin + BASE_PATH;
              respBody = JSON.stringify(metaObj);
            }
          } catch (e) {
            status = e.status || ((e.code === 'SQLITE_CONSTRAINT_UNIQUE' || e.code === 'SQLITE_CONSTRAINT_TRIGGER') ? 409 : 500);
            if (status >= 500) console.error('In-browser API error:', e);
            respBody = JSON.stringify({
              error: status === 500 ? 'Lỗi hệ thống, vui lòng thử lại' : e.message
            });
          }
          const capturedOps = wasmDb._opLog || [];
          wasmDb._opLog = null;
          return { status, respHeaders, respBody, pendingSidOp, capturedOps };
        };

        let attempt = await executeOnce();

        if (wasmDb._dirty) {
          const syncRes = await pushCommittedDb();
          if (syncRes.conflict) {
            // Another client wrote simultaneously; replay onto the newly pulled cloud snapshot without resending emails
            if (appPath === '/api/auth/register' || appPath === '/api/auth/register/resend') {
              wasmDb._dirty = false;
              wasmDb.replayOps(attempt.capturedOps);
              if (wasmDb._dirty) await pushCommittedDb();
            } else {
              attempt = await executeOnce();
              if (wasmDb._dirty) await pushCommittedDb();
            }
          }
        }

        if (attempt.pendingSidOp) {
          try {
            if (attempt.pendingSidOp.type === 'set') localStorage.setItem(SID_STORAGE_KEY, attempt.pendingSidOp.val);
            else localStorage.removeItem(SID_STORAGE_KEY);
          } catch {}
        }

        return new Response(attempt.respBody, { status: attempt.status, headers: attempt.respHeaders });
      });
    }

    if (BASE_PATH && /^\\/(html|css|js|picture)\\//.test(parsed.pathname)) {
      return nativeFetch(BASE_PATH + parsed.pathname + parsed.search, init);
    }
  }

  return nativeFetch(input, init);
};

await import(BASE_PATH + '/js/main.js?v=1.8.4');
`;
writeFileSync(join(outDir, 'pages-boot.js'), bootCode.trimStart(), 'utf8');

// 8. Generate index.html and 404.html (SPA fallback for deep links on GitHub Pages)
const rawHtml = readFileSync(join(root, 'frontend', 'html', 'index.html'), 'utf8');
const buildEntryHtml = () => rawHtml
    .replace('href="/picture/branding/favicon.svg"', `href="${configuredBase}/picture/branding/favicon.svg"`)
    .replace(/href="\/css\/main\.css\?v=[^"]+"/, `href="${configuredBase}/css/main.css?v=1.8.4"`)
    .replace(/<script type="module" src="\/js\/main\.js\?v=[^"]+"><\/script>/, `<script type="module" src="${configuredBase}/pages-boot.js?v=1.8.4"></script>`);

const finalHtml = buildEntryHtml();
writeFileSync(join(outDir, 'index.html'), finalHtml, 'utf8');
writeFileSync(join(outDir, '404.html'), finalHtml, 'utf8');

console.log(`Built GitHub Pages bundle in ${outDir} (basePath="${configuredBase || '/'}")`);
