import { fail } from '../http/response.mjs';
export const isoDate = s => {
    const n = Date.parse(s);
    if (!Number.isFinite(n))
        fail(400, 'Ngày hoặc giờ không hợp lệ');
    return new Date(n).toISOString();
};
export const integer = (v, fallback = 0) => v === null || v === undefined || v === '' ? fallback : Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : fallback;
export const safeText = (v, max = 300) => String(v ?? '').trim().slice(0, max);
