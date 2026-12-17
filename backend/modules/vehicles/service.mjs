import { airportOptions } from '../airports/service.mjs';
import { all, one } from '../../database/connection.mjs';
export function carData(row, user) {
    if (!row)
        return null;
    const rating = one('SELECT AVG(r.rating) AS avg, COUNT(*) AS count FROM reviews r JOIN bookings b ON b.id=r.booking_id AND b.renter_id=r.author_id WHERE r.car_id=?', row.id);
    const gallery = all('SELECT url,caption FROM car_images WHERE car_id=? ORDER BY sort_order,id', row.id);
    const images = gallery.length ? gallery : [
        {
            url: row.image || '/picture/placeholders/car-1.svg', caption: 'Ảnh xe'
        }
    ];
    const ownerPhone = String(row.owner_phone || row.owner_reg_phone || process.env.SUPPORT_PHONE || '0900000001').trim();
    const ownerEmail = String(row.owner_email || '').trim();
    return {
        id: row.id, ownerId: row.owner_id, ownerName: row.owner_name || '', ownerPhone, ownerEmail, brand: row.brand, model: row.model, year: row.year, category: row.category, seats: row.seats, transmission: row.transmission, fuel: row.fuel, city: row.city, location: row.location, description: row.description, image: images[0].url, images, airports: airportOptions(row.id), priceDay: row.price_day, weekendPrice: row.weekend_price, deposit: row.deposit, kmLimit: row.km_limit, excessKmFee: row.excess_km_fee, instantBook: !!row.instant_book, deliveryFee: row.delivery_fee, status: row.status, insuranceExpiry: row.insurance_expiry, inspectionExpiry: row.inspection_expiry, features: JSON.parse(row.features || '[]'), rating: rating.count ? Math.round(rating.avg * 10) / 10 : null, reviews: rating.count, isFavorite: !!(user && one('SELECT 1 FROM favorites WHERE user_id=? AND car_id=?', user.id, row.id)), adminNote: row.admin_note || ''
    };
}
export const carRowSql = 'SELECT c.*,u.full_name AS owner_name,u.phone AS owner_phone,u.email AS owner_email,(SELECT phone FROM owner_registrations WHERE user_id=c.owner_id LIMIT 1) AS owner_reg_phone FROM cars c JOIN users u ON u.id=c.owner_id';
export const carById = id => one(`${carRowSql} WHERE c.id=?`, id);
