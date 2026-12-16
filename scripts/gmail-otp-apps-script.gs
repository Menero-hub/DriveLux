/**
 * DriveLux — Free Real Gmail OTP Verification Service (Google Apps Script Web App)
 *
 * Cách triển khai miễn phí 100% trên tài khoản Gmail:
 * 1. Truy cập https://script.google.com -> bấm "Dự án mới" (New project).
 * 2. Xóa đoạn mã mặc định, dán toàn bộ tệp này vào Code.gs rồi bấm Lưu (Ctrl+S).
 * 3. Bấm "Triển khai" (Deploy) -> "Tùy chọn triển khai mới" (New deployment):
 *    - Chọn loại (Select type): "Ứng dụng web" (Web app)
 *    - Thực thi dưới dạng (Execute as): "Tôi" (Me)
 *    - Ai có quyền truy cập (Who has access): "Bất kỳ ai" (Anyone)
 * 4. Bấm "Triển khai" (Deploy) -> Cấp quyền Gmail (Authorize access) -> Sao chép URL Web App (https://script.google.com/macros/s/.../exec).
 */
const CODE_TTL_SECONDS = 600;     // 10 phút
const COOLDOWN_SECONDS = 55;      // Chống spam gửi liên tiếp
const MAX_VERIFY_ATTEMPTS = 5;    // Tối đa 5 lần nhập sai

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

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = String(body.action || '');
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
