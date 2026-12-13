import { resolveDelivery } from '../airports/service.mjs';
import { cleanupExpired } from '../../jobs/expire-reservations.mjs';
import { integer } from '../../shared/validation.mjs';
import { all } from '../../database/connection.mjs';
import { carById, carData, carRowSql } from './service.mjs';
import { availableCar, validDates } from '../bookings/availability.mjs';
import { fail, send } from '../../http/response.mjs';
import { accountRole, isOwnerOf, userFrom } from '../auth/service.mjs';
import { quote } from '../bookings/pricing.mjs';
export async function handleVehiclesRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'GET' && pathname === '/api/cars') {
        cleanupExpired();
        const params = url.searchParams;
        const conditions = [
            "c.status='APPROVED'", "c.insurance_expiry>=date('now')", "c.inspection_expiry>=date('now')"
        ], args = [];
        if (params.get('airport')) {
            conditions.push('EXISTS (SELECT 1 FROM car_airports ca JOIN airports a ON a.id=ca.airport_id WHERE ca.car_id=c.id AND ca.airport_id=? AND a.enabled=1)');
            args.push(params.get('airport'));
        }
        if (params.get('city')) {
            conditions.push('c.city=?');
            args.push(params.get('city'));
        }
        if (params.get('category')) {
            conditions.push('c.category=?');
            args.push(params.get('category'));
        }
        if (params.get('transmission')) {
            conditions.push('c.transmission=?');
            args.push(params.get('transmission'));
        }
        if (params.get('fuel')) {
            conditions.push('c.fuel=?');
            args.push(params.get('fuel'));
        }
        if (params.get('seats')) {
            conditions.push('c.seats>=?');
            args.push(integer(params.get('seats')));
        }
        if (params.get('minPrice')) {
            conditions.push('c.price_day>=?');
            args.push(integer(params.get('minPrice')));
        }
        if (params.get('maxPrice')) {
            conditions.push('c.price_day<=?');
            args.push(integer(params.get('maxPrice')));
        }
        if (params.get('q')) {
            conditions.push('(c.brand LIKE ? OR c.model LIKE ? OR c.location LIKE ?)');
            const q = `%${params.get('q').slice(0, 100)}%`;
            args.push(q, q, q);
        }
        const sorts = {
            priceAsc: 'c.price_day ASC', priceDesc: 'c.price_day DESC', newest: 'c.id DESC', popular: '(SELECT COUNT(*) FROM bookings b WHERE b.car_id=c.id) DESC'
        };
        const sort = sorts[params.get('sort')] || 'c.id ASC';
        let results = all(`${carRowSql} WHERE ${conditions.join(' AND ')} ORDER BY ${sort}`, ...args);
        if (params.get('start') && params.get('end')) {
            const { startAt, endAt } = validDates(params.get('start'), params.get('end'));
            results = results.filter(c => availableCar(c, startAt, endAt));
        }
        const total = results.length, limit = Math.min(48, Math.max(1, integer(params.get('limit'), 24))), page = Math.max(1, integer(params.get('page'), 1));
        return send(res, 200, {
            cars: results.slice((page - 1) * limit, page * limit).map(c => carData(c, userFrom(req))), total, page, pages: Math.max(1, Math.ceil(total / limit))
        });
    }
    const carMatch = pathname.match(/^\/api\/cars\/(\d+)$/);
    if (method === 'GET' && carMatch) {
        const car = carById(Number(carMatch[1]));
        if (!car)
            fail(404, 'Không tìm thấy xe');
        const u = userFrom(req);
        if (car.status !== 'APPROVED' && !(u && (accountRole(u) === 'ADMIN' || isOwnerOf(u, car))))
            fail(404, 'Xe chưa được công khai');
        return send(res, 200, {
            car: carData(car, u)
        });
    }
    const quoteMatch = pathname.match(/^\/api\/cars\/(\d+)\/quote$/);
    if (method === 'GET' && quoteMatch) {
        cleanupExpired();
        const car = carById(Number(quoteMatch[1]));
        if (!car || car.status !== 'APPROVED')
            fail(404, 'Xe không khả dụng');
        const start = url.searchParams.get('start'), end = url.searchParams.get('end');
        const { startAt, endAt } = validDates(start, end);
        const delivery = resolveDelivery(car,{deliveryMethod:url.searchParams.get('deliveryMethod') || (url.searchParams.get('delivery') === 'true'?'DELIVERY':'PICKUP'), airportId:url.searchParams.get('airportId'),airportTerminal:url.searchParams.get('airportTerminal'),flightNumber:url.searchParams.get('flightNumber'),arrivalAt:url.searchParams.get('arrivalAt'),startAt});
        return send(res, 200, {
            available: availableCar(car, startAt, endAt), price: {...quote(car, startAt, endAt, false, delivery.fee), deliveryMethod:delivery.method, airport:delivery.airport}
        });
    }
    return false;
}
