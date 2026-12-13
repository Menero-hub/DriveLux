import { vehicleGalleries } from '../../media/vehicle-galleries.mjs';
export function migrateAdditionalGalleries(db) {
    const name = '2026_11_v14_additional_vehicle_galleries';
    db.exec('BEGIN IMMEDIATE');
    try {
        if (!db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(name)) {
            const find = db.prepare(`SELECT c.id FROM cars c JOIN users u ON u.id=c.owner_id
    WHERE c.brand=? AND c.model=? AND c.image IN (?,?) AND u.email=?
    AND NOT EXISTS(SELECT 1 FROM car_images i WHERE i.car_id=c.id)`);
            const insert = db.prepare('INSERT INTO car_images(car_id,url,caption,sort_order) VALUES(?,?,?,?)');
            for (const gallery of vehicleGalleries) {
                for (const car of find.all(gallery.brand, gallery.model, gallery.legacyImage, gallery.placeholderImage, gallery.ownerEmail)) {
                    gallery.images.forEach((image, index) => insert.run(car.id, image.url, image.caption, index));
                    db.prepare('UPDATE cars SET image=? WHERE id=?').run(gallery.images[0].url, car.id);
                }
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
