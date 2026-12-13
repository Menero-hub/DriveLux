import { seedVehicleGalleries } from '../../media/legacy-galleries.mjs';
export function migrateVehicleGalleries(db) {
    const migration = '2026_11_vehicle_galleries';
    db.exec('BEGIN IMMEDIATE');
    try {
        if (!db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(migration)) {
            const findCars = db.prepare(`SELECT c.id FROM cars c JOIN users u ON u.id=c.owner_id
        WHERE c.brand=? AND c.model=? AND c.image=? AND u.email=?
        AND NOT EXISTS(SELECT 1 FROM car_images i WHERE i.car_id=c.id)`);
            const addImage = db.prepare('INSERT INTO car_images(car_id,url,caption,sort_order) VALUES(?,?,?,?)');
            const setCover = db.prepare('UPDATE cars SET image=? WHERE id=?');
            for (const gallery of seedVehicleGalleries) {
                for (const car of findCars.all(gallery.brand, gallery.model, gallery.legacyImage, gallery.ownerEmail)) {
                    gallery.images.forEach((image, index) => addImage.run(car.id, image.url, image.caption, index));
                    setCover.run(gallery.images[0].url, car.id);
                }
            }
            db.prepare('INSERT INTO schema_migrations(name) VALUES(?)').run(migration);
        }
        db.exec('COMMIT');
    }
    catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}
