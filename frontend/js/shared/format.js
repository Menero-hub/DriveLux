export function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}
export function money(v) { return new Intl.NumberFormat('vi-VN').format(Number(v || 0)) + ' ₫'; }
export function imageCar(car) { return esc(car.image || '/picture/placeholders/car-1.svg'); }
