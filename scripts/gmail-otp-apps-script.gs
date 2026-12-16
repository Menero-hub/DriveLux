/**
 * DriveLux — Free Real Gmail OTP + Centralized Cloud SQLite Sync Service (Google Apps Script)
 *
 * Chức năng:
 * 1. Gửi & đối soát mã OTP 6 số thật qua Gmail (MailApp + CacheService).
 * 2. Lưu trữ & đồng bộ tập trung cơ sở dữ liệu SQLite (nén Gzip + Base64) cho https://drivelux.ap.vn
 *    bằng PropertiesService + LockService (khóa mutex chống ghi đè dữ liệu giữa nhiều trình duyệt/thiết bị/tab).
 */
const CODE_TTL_SECONDS = 600;
const COOLDOWN_SECONDS = 55;
const MAX_VERIFY_ATTEMPTS = 5;
const DB_CHUNK_SIZE = 8000;
const DB_MAX_CHARS = 440000;

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function generateSixDigitCode() {
  var seed = Utilities.getUuid().replace(/-/g, '');
  var num = parseInt(seed.slice(0, 8), 16) % 1000000;
  var str = String(num);
  while (str.length < 6) str = '0' + str;
  return str;
}

function readCloudDb(allProps) {
  if (!allProps || !allProps.db_meta) return { version: 0, chunks: 0, data: '' };
  var meta = JSON.parse(allProps.db_meta);
  var parts = [];
  for (var i = 0; i < meta.chunks; i++) {
    parts.push(allProps['db_chunk_' + i] || '');
  }
  return { version: Number(meta.version || 0), chunks: Number(meta.chunks || 0), data: parts.join('') };
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(body.action || '');

    // --- 1. Đọc bản chụp SQLite tập trung từ Cloud ---
    if (action === 'db_pull') {
      var props = PropertiesService.getScriptProperties();
      var metaRaw = props.getProperty('db_meta');
      if (!metaRaw) {
        return jsonResponse({ ok: true, version: 0, empty: true });
      }
      var meta = JSON.parse(metaRaw);
      var currentVersion = Number(meta.version || 0);
      if (Number(body.sinceVersion || -1) === currentVersion) {
        return jsonResponse({ ok: true, version: currentVersion, unchanged: true });
      }
      var snapshot = readCloudDb(props.getProperties());
      return jsonResponse({ ok: true, version: snapshot.version, data: snapshot.data });
    }

    // --- 2. Ghi bản chụp SQLite tập trung có khóa Mutex & kiểm tra phiên bản chống ghi đè ---
    if (action === 'db_push') {
      var rawData = String(body.data || '');
      if (rawData.length < 100 || rawData.length > DB_MAX_CHARS) {
        return jsonResponse({ ok: false, error: 'Kích thước dữ liệu đồng bộ không hợp lệ' });
      }
      var lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try {
        var scriptProps = PropertiesService.getScriptProperties();
        var allProps = scriptProps.getProperties();
        var current = readCloudDb(allProps);
        var baseVersion = Number(body.baseVersion || 0);

        if (baseVersion !== current.version) {
          return jsonResponse({
            ok: false,
            conflict: true,
            version: current.version,
            data: current.data
          });
        }

        var newVersion = current.version + 1;
        var chunkCount = Math.ceil(rawData.length / DB_CHUNK_SIZE);
        var batch = {
          db_meta: JSON.stringify({
            version: newVersion,
            chunks: chunkCount,
            updatedAt: Date.now()
          })
        };
        for (var i = 0; i < chunkCount; i++) {
          batch['db_chunk_' + i] = rawData.slice(i * DB_CHUNK_SIZE, (i + 1) * DB_CHUNK_SIZE);
        }
        scriptProps.setProperties(batch, false);
        for (var oldIdx = chunkCount; oldIdx < current.chunks; oldIdx++) {
          scriptProps.deleteProperty('db_chunk_' + oldIdx);
        }

        return jsonResponse({ ok: true, version: newVersion });
      } finally {
        lock.releaseLock();
      }
    }

    // --- 3. Gửi mã OTP 6 số thật qua Gmail ---
    var email = String(body.email || '').trim().toLowerCase();
    var cache = CacheService.getScriptCache();

    if (action === 'send') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ ok: false, error: 'Địa chỉ email không hợp lệ' });
      }
      var cooldownKey = 'cd:' + email;
      if (cache.get(cooldownKey)) {
        return jsonResponse({ ok: false, error: 'Vui lòng đợi 60 giây trước khi gửi lại mã' });
      }

      var fullName = String(body.fullName || 'Quý khách').trim().slice(0, 100);
      var code = generateSixDigitCode();
      var token = Utilities.getUuid().replace(/-/g, '');

      var textBody =
        'Xin chào ' + fullName + ',\n\n' +
        'Mã xác minh đăng ký tài khoản DriveLux của bạn là: ' + code + '\n' +
        'Mã có hiệu lực trong 10 phút. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.\n\n' +
        'Nếu bạn không thực hiện đăng ký tại https://drivelux.ap.vn, vui lòng bỏ qua email này.';

      var htmlBody =
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;padding:28px 24px;color:#17201e;border:1px solid #ece8df;border-radius:14px;background:#ffffff">' +
          '<div style="font-size:12px;font-weight:700;letter-spacing:2px;color:#9a7b4f;text-transform:uppercase;margin-bottom:8px">DRIVELUX MARKETPLACE</div>' +
          '<h2 style="margin:0 0 14px;font-size:22px;color:#0c1115">Xác minh tài khoản DriveLux</h2>' +
          '<p style="margin:0 0 12px;line-height:1.6">Xin chào <strong>' + escapeHtml(fullName) + '</strong>,</p>' +
          '<p style="margin:0 0 14px;line-height:1.6">Sử dụng mã gồm 6 chữ số dưới đây để hoàn tất đăng ký tài khoản trên <strong>drivelux.ap.vn</strong>:</p>' +
          '<div style="font-size:34px;font-weight:700;letter-spacing:10px;background:#f6f2e9;color:#0c1115;padding:16px 20px;border-radius:12px;text-align:center;margin:18px 0">' + code + '</div>' +
          '<p style="margin:0 0 12px;line-height:1.6;font-size:14px">Mã có hiệu lực trong <strong>10 phút</strong>. Không chia sẻ mã này cho bất kỳ ai.</p>' +
          '<hr style="border:0;border-top:1px solid #eee;margin:20px 0" />' +
          '<p style="margin:0;color:#7a827e;font-size:12px;line-height:1.5">Nếu bạn không yêu cầu tạo tài khoản DriveLux, hãy bỏ qua email này.</p>' +
        '</div>';

      MailApp.sendEmail({
        to: email,
        name: 'DriveLux',
        subject: code + ' là mã xác minh DriveLux của bạn',
        body: textBody,
        htmlBody: htmlBody
      });

      cache.put('otp:' + token, JSON.stringify({ email: email, code: code, attempts: 0 }), CODE_TTL_SECONDS);
      cache.put(cooldownKey, '1', COOLDOWN_SECONDS);

      return jsonResponse({ ok: true, token: token });
    }

    // --- 4. Xác minh mã OTP 6 số ---
    if (action === 'verify') {
      var token = String(body.token || '').trim();
      var submitted = String(body.code || '').trim();
      if (!token) return jsonResponse({ ok: true, verified: false, expired: true });

      var rawEntry = cache.get('otp:' + token);
      if (!rawEntry) return jsonResponse({ ok: true, verified: false, expired: true });

      var entry = JSON.parse(rawEntry);
      if (entry.email === email && entry.code === submitted) {
        cache.remove('otp:' + token);
        return jsonResponse({ ok: true, verified: true });
      }

      entry.attempts = Number(entry.attempts || 0) + 1;
      if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
        cache.remove('otp:' + token);
        return jsonResponse({ ok: true, verified: false, locked: true });
      }
      cache.put('otp:' + token, JSON.stringify(entry), CODE_TTL_SECONDS);
      return jsonResponse({ ok: true, verified: false });
    }

    return jsonResponse({ ok: false, error: 'Hành động không hợp lệ' });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
