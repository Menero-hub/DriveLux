import { legacyAssetPaths } from '../../media/asset-paths.mjs';
export function migrateAssetPaths(db) {
    const name = '2026_11_v14_asset_paths';
    db.exec('BEGIN IMMEDIATE');
    try {
        if (!db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(name)) {
            const cover = db.prepare('UPDATE cars SET image=? WHERE image=?');
            const gallery = db.prepare('UPDATE car_images SET url=? WHERE url=?');
            for (const [oldPath, newPath] of Object.entries(legacyAssetPaths)) {
                cover.run(newPath, oldPath);
                const duplicates = db.prepare('SELECT legacy.id FROM car_images legacy WHERE legacy.url=? AND EXISTS (SELECT 1 FROM car_images current WHERE current.car_id=legacy.car_id AND current.url=?)').all(oldPath, newPath);
                for (const duplicate of duplicates)
                    db.prepare('DELETE FROM car_images WHERE id=?').run(duplicate.id);
                gallery.run(newPath, oldPath);
            }
            db.prepare('INSERT INTO schema_migrations(name) VALUES(?)').run(name);
        }
        db.exec('COMMIT');
    }
    catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}
