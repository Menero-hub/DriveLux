import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
export function verifyPassword(password, hash) {
    try {
        const [salt, expected] = hash.split(':');
        const value = scryptSync(String(password), salt, 64);
        return timingSafeEqual(value, Buffer.from(expected, 'hex'));
    }
    catch {
        return false;
    }
}
export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
    return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
