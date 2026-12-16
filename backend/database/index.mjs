import { seedStarterCatalog } from './seeds/catalog.mjs';
import { migrateCheckout } from './migrations/06-checkout.mjs';
import { migrateVerification } from './migrations/07-verification.mjs';
import { migrateOwnerAirports } from './migrations/05-owner-airports.mjs';
import { migrateRebooking } from './migrations/01-rebooking.mjs';
import { seedDatabase } from './seeds/index.mjs';
import { migrateVehicleGalleries } from './migrations/02-existing-galleries.mjs';
import { migrateAssetPaths } from './migrations/03-asset-paths.mjs';
import { migrateAdditionalGalleries } from './migrations/04-additional-galleries.mjs';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
const schemaFiles = [
    "01-accounts.sql", "02-vehicles.sql", "03-bookings.sql", "04-payments.sql", "05-handover.sql", "06-favorites-reviews.sql", "07-audit.sql", "08-availability-triggers.sql", "09-support.sql", "10-registration.sql"
];
export function createDatabase(file = process.env.DB_PATH || './data/drivelux.sqlite', { initialize } = {}) {
    const destination = file === ':memory:' ? file : resolve(file);
    if (destination !== ':memory:' && !existsSync(dirname(destination)))
        mkdirSync(dirname(destination), {
            recursive: true
        });
    const db = new DatabaseSync(destination);
    db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    for (const name of schemaFiles) {
        db.exec(readFileSync(new URL('./schema/' + name, import.meta.url), 'utf8'));
    }
    migrateRebooking(db);
    // Test suites may explicitly prepare an isolated database before normal initialization.
    if (initialize) initialize(db);
    seedDatabase(db);
    migrateVehicleGalleries(db);
    migrateAssetPaths(db);
    migrateAdditionalGalleries(db);
    migrateOwnerAirports(db);
    migrateCheckout(db);
    migrateVerification(db);
    seedStarterCatalog(db);
    return db;
}
