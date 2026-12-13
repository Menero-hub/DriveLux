import { openDialog } from '../../components/modal.js';
import { qrSvg, downloadQrPng } from '../../components/qr.js';
import { esc } from '../../shared/format.js';
import { icon } from '../../shared/icons.js';
import { state } from '../../core/state.js';
import { toast } from '../../components/feedback.js';
// Public base address for QR codes; falls back to the current origin during local development.
export const siteUrl = (path = '/') => (state.meta?.publicUrl && !/localhost|127\.0\.0\.1/.test(state.meta.publicUrl) ? state.meta.publicUrl : location.origin) + path;
export function shareDialog(path, title) {
    const url = siteUrl(path);
    openDialog(`<div class="modal-head"><span class="preview-badge">${icon('spark', 16)} CHIA SẺ</span><h2>${esc(title)}</h2><p>Quét mã bằng camera điện thoại để mở trang.</p></div><div class="qr-share"><div class="qr-frame">${qrSvg(url, { label: 'Mã QR ' + title, level: 'Q' })}</div><p class="qr-url" translate="no">${esc(url)}</p><div class="qr-share-actions"><button class="btn btn-primary btn-small" data-action="qr-download" data-url="${esc(url)}" data-name="${esc(path === '/' ? 'drivelux' : 'drivelux' + path.replace(/\W+/g, '-'))}">Tải ảnh QR (PNG)</button><button class="btn btn-outline btn-small" data-action="copy-link" data-url="${esc(url)}">Sao chép liên kết</button></div></div>`);
}
export const shareActions = {
    'share-page': el => shareDialog(el.dataset.path || location.pathname, el.dataset.title || document.title),
    'qr-download': el => downloadQrPng(el.dataset.url, `${el.dataset.name || 'drivelux'}-qr.png`, { caption: el.dataset.url.replace(/^https?:\/\//, '') }),
    'copy-link': async el => {
        try { await navigator.clipboard.writeText(el.dataset.url); toast('Đã sao chép liên kết'); }
        catch { toast('Không sao chép được, hãy chọn và sao chép thủ công', true); }
    }
};
export function siteQrCard() {
    const url = siteUrl('/');
    return `<div class="portal-card qr-site-card"><div class="qr-frame">${qrSvg(url, { label: 'Mã QR website', level: 'Q' })}</div><div><h3>Mã QR website</h3><p>In mã này lên tờ rơi, standee hoặc dán trên xe để khách mở <strong translate="no">${esc(url)}</strong>. Khi đưa web lên tên miền thật, mã tự đổi theo địa chỉ mới.</p><div class="qr-share-actions" style="justify-content:flex-start"><button class="btn btn-dark btn-small" data-action="qr-download" data-url="${esc(url)}" data-name="drivelux-website">Tải QR in ấn (PNG)</button><button class="btn btn-outline btn-small" data-action="copy-link" data-url="${esc(url)}">Sao chép liên kết</button></div></div></div>`;
}
