import qrcode from '../vendor/qrcode-generator.js';
import { esc } from '../shared/format.js';
// Renders QR codes locally in the browser: nothing about the payment or link is sent to a third-party QR service.
function matrix(text, level = 'M') {
    const qr = qrcode(0, level);
    qr.addData(text, 'Byte');
    qr.make();
    return qr;
}
export function qrSvg(text, { label = 'Mã QR', level = 'M', margin = 4 } = {}) {
    const qr = matrix(text, level), count = qr.getModuleCount(), size = count + margin * 2;
    let path = '';
    for (let row = 0; row < count; row += 1) {
        for (let col = 0; col < count; col += 1) if (qr.isDark(row, col)) path += `M${col + margin} ${row + margin}h1v1h-1z`;
    }
    return `<svg class="qr-svg" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#0c1115"/></svg>`;
}
// High resolution PNG for printing (posters, stickers on cars, flyers).
export function downloadQrPng(text, filename, { level = 'Q', scale = 24, caption = '' } = {}) {
    const qr = matrix(text, level), count = qr.getModuleCount(), margin = 4, size = (count + margin * 2) * scale;
    const footer = caption ? Math.round(scale * 5) : 0;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size + footer;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0c1115';
    for (let row = 0; row < count; row += 1) {
        for (let col = 0; col < count; col += 1) if (qr.isDark(row, col)) ctx.fillRect((col + margin) * scale, (row + margin) * scale, scale, scale);
    }
    if (caption) {
        ctx.font = `600 ${Math.round(scale * 1.9)}px Manrope, Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(caption, size / 2, size + footer * 0.35);
    }
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    document.body.append(link);
    link.click();
    link.remove();
}
