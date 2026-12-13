import { createDatabase } from './index.mjs';
import { databasePath } from '../config/paths.mjs';
export const db = createDatabase(databasePath);
export const one = (query, ...args) => db.prepare(query).get(...args);
export const all = (query, ...args) => db.prepare(query).all(...args);
export const run = (query, ...args) => db.prepare(query).run(...args);
export function transaction(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const result = fn();
        db.exec('COMMIT');
        return result;
    }
    catch (e) {
        db.exec('ROLLBACK');
        throw e;
    }
}
