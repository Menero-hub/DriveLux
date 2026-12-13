import { seedCars } from './vehicles.mjs';
import { vehicleGalleries } from '../../media/vehicle-galleries.mjs';

// Local starter catalog. Never create demo users or insert sample cars in production.
// Run once after migrations, so current photo URLs and airport tables are available.
export function seedStarterCatalog(db) {
    if (process.env.NODE_ENV === 'production') return;
    const key = 'starter_catalog_admin_v1';
    db.exec('BEGIN IMMEDIATE');
    try {
        if (!db.prepare('SELECT 1 FROM schema_migrations WHERE name=?').get(key)) {
            // Do not mix sample cars into an existing real or test fleet.
            if (!db.prepare('SELECT 1 FROM cars LIMIT 1').get()) {
                const admin = db.prepare("SELECT id FROM users WHERE role='ADMIN' ORDER BY id LIMIT 1").get();
                const insert = db.prepare(`INSERT INTO cars(owner_id,brand,model,year,category,seats,transmission,fuel,city,location,price_day,weekend_price,deposit,instant_book,delivery_fee,image,description,features,status,insurance_expiry,inspection_expiry)
                    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'APPROVED','2028-12-31','2028-12-31')`);
                const addImage = db.prepare('INSERT INTO car_images(car_id,url,caption,sort_order) VALUES(?,?,?,?)');
                const addAirport = db.prepare('INSERT INTO car_airports(car_id,airport_id,fee) VALUES(?,?,?)');
                for (const [, ...car] of seedCars) {
                    const gallery = vehicleGalleries.find(g => g.brand === car[0] && g.model === car[1]);
                    if (!gallery) throw new Error('Missing starter car gallery');
                    car[14] = gallery.images[0].url;
                    const id = Number(insert.run(admin.id, ...car).lastInsertRowid);
                    gallery.images.forEach((image, i) => addImage.run(id, image.url, image.caption, i));
                    for (const airport of db.prepare('SELECT id FROM airports WHERE city=?').all(car[7])) {
                        addAirport.run(id, airport.id, car[7] === 'Hà Nội' ? 300000 : car[7] === 'Hồ Chí Minh' ? 180000 : 150000);
                    }
                }
            }
            db.prepare('INSERT INTO schema_migrations(name) VALUES(?)').run(key);
        }
        db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
}
