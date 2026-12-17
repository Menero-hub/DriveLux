import { activateRole, isOwnerOf, publicUser, requireOwner, required } from '../auth/service.mjs';
import { body, fail, send } from '../../http/response.mjs';
import { all, one, run, transaction } from '../../database/connection.mjs';
import { carById, carData, carRowSql } from '../vehicles/service.mjs';
import { integer, isoDate, safeText } from '../../shared/validation.mjs';
import { nowISO } from '../../shared/datetime.mjs';
import { adminAudit } from '../audit/service.mjs';
import { cleanupExpired } from '../../jobs/expire-reservations.mjs';
import { fullBooking } from '../bookings/service.mjs';

function validCarImageSource(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (/^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
        if (trimmed.length > 260000) fail(400, 'Ảnh tải lên quá lớn, vui lòng chọn ảnh nhỏ hơn');
        return trimmed;
    }
    const clean = safeText(trimmed, 300);
    if (
        clean.startsWith('/assets/cars/') ||
        clean.startsWith('/picture/cars/') ||
        clean.startsWith('/picture/placeholders/') ||
        /^https:\/\/images\.unsplash\.com\//.test(clean)
    ) {
        return clean;
    }
    fail(400, 'Nguồn ảnh không được hỗ trợ');
}

function normalizeUploadedGallery(d, brand, model) {
    const rawList = Array.isArray(d.images) && d.images.length
        ? d.images
        : (d.image ? [d.image] : []);
    if (rawList.length > 4) fail(400, 'Tối đa 4 ảnh cho mỗi xe');
    const urls = rawList.map(validCarImageSource).filter(Boolean);
    const cover = urls[0] || '/picture/placeholders/car-1.svg';
    const gallery = urls.map((url, idx) => ({
        url,
        caption: `${brand} ${model} - Ảnh ${idx + 1}`,
        sortOrder: idx
    }));
    return { cover, gallery };
}

export async function handleOwnerRoutes(req, res, url) {
    const pathname = url.pathname, method = req.method;
    if (method === 'POST' && pathname === '/api/owner/onboard') {

        const user=required(req);
        if(user.role!=='USER') fail(403,'Tài khoản quản trị không đăng ký nghiệp vụ chủ xe');
        if(user.is_owner) return send(res,200,{user:publicUser(activateRole(req,'OWNER')),alreadyRegistered:true});
        const data=await body(req),name=safeText(data.fullName,100),phone=safeText(data.phone,20).replace(/[\s.-]/g,''),city=safeText(data.city,80);
        if(name.length<2||! /^(?:0\d{9}|\+84\d{9})$/.test(phone)||!['Hà Nội','Hồ Chí Minh','Đà Nẵng'].includes(city)||data.acceptTerms!==true)
            fail(400,'Cần họ tên, số điện thoại hợp lệ, khu vực và đồng ý điều kiện dành cho chủ xe');
        transaction(()=>{
            if(one('SELECT is_owner FROM users WHERE id=?',user.id).is_owner) return;
            run('INSERT INTO owner_registrations(user_id,contact_name,phone,city,terms_version) VALUES(?,?,?,?,?)',user.id,name,phone,city,'1.6');
            run('UPDATE users SET is_owner=1,full_name=?,phone=? WHERE id=?',name,phone,user.id);
            adminAudit(user,'OWNER_REGISTERED',user.id,city);
        });
        return send(res,201,{user:publicUser(activateRole(req,'OWNER'))});
    }
    if (method === 'GET' && pathname === '/api/owner/cars') {
        const u = requireOwner(req);
        const cars = all(`${carRowSql} WHERE c.owner_id=? ORDER BY c.id DESC`, u.id);
        return send(res, 200, {
            cars: cars.map(c => carData(c, u))
        });
    }
    if (method === 'POST' && pathname === '/api/owner/cars') {
        const u = requireOwner(req);
        if (!u.verified)
            fail(403, 'Cần xác minh hồ sơ chủ xe trước khi đăng xe');
        const d = await body(req);
        const brand = safeText(d.brand, 60), model = safeText(d.model, 70), city = safeText(d.city, 80), location = safeText(d.location, 200), description = safeText(d.description, 1400);
        const year = integer(d.year), seats = integer(d.seats), price = integer(d.priceDay), weekend = integer(d.weekendPrice || price), deposit = integer(d.deposit), delivery = integer(d.deliveryFee), km = integer(d.kmLimit, 300);
        if (!brand || !model || !city || !location || year < 2000 || year > new Date().getFullYear() + 1 || seats < 2 || seats > 16 || price < 100000 || price > 100000000 || weekend < price || weekend > price * 1.5 || deposit < 0 || delivery < 0 || km < 50 || ![
            'Tự động', 'Số sàn'
        ].includes(d.transmission) || ![
            'Xăng', 'Dầu', 'Điện', 'Hybrid'
        ].includes(d.fuel))
            fail(400, 'Thông tin xe không hợp lệ');
        const insurance = safeText(d.insuranceExpiry, 10), inspection = safeText(d.inspectionExpiry, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(insurance) || !/^\d{4}-\d{2}-\d{2}$/.test(inspection) || insurance < nowISO().slice(0, 10) || inspection < nowISO().slice(0, 10))
            fail(400, 'Giấy tờ phải còn hạn sử dụng');
        const { cover, gallery } = normalizeUploadedGallery(d, brand, model);
        const features = Array.isArray(d.features) ? JSON.stringify(d.features.map(v => safeText(v, 50)).slice(0, 12)) : '[]';
        const id = transaction(() => {
            const carId = Number(run(`INSERT INTO cars(owner_id,brand,model,year,category,seats,transmission,fuel,city,location,description,image,price_day,weekend_price,deposit,km_limit,instant_book,delivery_fee,status,insurance_expiry,inspection_expiry,features) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'PENDING',?,?,?)`, u.id, brand, model, year, safeText(d.category, 50) || 'SUV', seats, d.transmission, d.fuel, city, location, description, cover, price, weekend, deposit, km, Number(!!d.instantBook), delivery, insurance, inspection, features).lastInsertRowid);
            for (const item of gallery) {
                run('INSERT INTO car_images(car_id,url,caption,sort_order) VALUES(?,?,?,?)', carId, item.url, item.caption, item.sortOrder);
            }
            return carId;
        });
        adminAudit(u, 'CAR_SUBMITTED', id);
        return send(res, 201, {
            car: carData(carById(id), u)
        });
    }
    if (method === 'GET' && pathname === '/api/owner/bookings') {
        const u = requireOwner(req);
        cleanupExpired();
        const bs = all('SELECT b.* FROM bookings b JOIN cars c ON c.id=b.car_id WHERE c.owner_id=? ORDER BY b.id DESC', u.id);
        return send(res, 200, {
            bookings: bs.map(fullBooking)
        });
    }
    const ownerPricingMatch = pathname.match(/^\/api\/owner\/cars\/(\d+)\/pricing$/);
    if (method === 'POST' && ownerPricingMatch) {
        const u = requireOwner(req), car = carById(Number(ownerPricingMatch[1]));
        if (!car || !isOwnerOf(u, car))
            fail(403, 'Không có quyền quản lý xe');
        const d = await body(req), price = integer(d.priceDay), weekend = integer(d.weekendPrice), deposit = integer(d.deposit), km = integer(d.kmLimit), delivery = integer(d.deliveryFee);
        if (price < 100000 || weekend < price || weekend > price * 1.5 || deposit < 0 || km < 50 || delivery < 0)
            fail(400, 'Giá thuê hoặc chính sách xe không hợp lệ');
        run('UPDATE cars SET price_day=?,weekend_price=?,deposit=?,km_limit=?,delivery_fee=?,instant_book=? WHERE id=?', price, weekend, deposit, km, delivery, d.instantBook ? 1 : 0, car.id);
        adminAudit(u, 'CAR_PRICING_UPDATED', car.id, `Giá ngày ${car.price_day} -> ${price}`);
        return send(res, 200, {
            car: carData(carById(car.id), u)
        });
    }
    const ownerPhotosMatch = pathname.match(/^\/api\/owner\/cars\/(\d+)\/photos$/);
    if (method === 'POST' && ownerPhotosMatch) {
        const u = requireOwner(req), car = carById(Number(ownerPhotosMatch[1]));
        if (!car || !isOwnerOf(u, car))
            fail(403, 'Không có quyền quản lý xe');
        const d = await body(req);
        if (!Array.isArray(d.images) || !d.images.length)
            fail(400, 'Vui lòng tải lên ít nhất 1 ảnh xe');
        const { cover, gallery } = normalizeUploadedGallery(d, car.brand, car.model);
        transaction(() => {
            run('UPDATE cars SET image=? WHERE id=?', cover, car.id);
            run('DELETE FROM car_images WHERE car_id=?', car.id);
            for (const item of gallery) {
                run('INSERT INTO car_images(car_id,url,caption,sort_order) VALUES(?,?,?,?)', car.id, item.url, item.caption, item.sortOrder);
            }
        });
        adminAudit(u, 'CAR_PHOTOS_UPDATED', car.id, `${gallery.length} ảnh`);
        return send(res, 200, {
            car: carData(carById(car.id), u)
        });
    }
    const ownerCarMatch = pathname.match(/^\/api\/owner\/cars\/(\d+)\/(hide|show|maintenance)$/);
    if (method === 'POST' && ownerCarMatch) {
        const u = requireOwner(req), car = carById(Number(ownerCarMatch[1])), action = ownerCarMatch[2];
        if (!car || !isOwnerOf(u, car))
            fail(403, 'Không có quyền quản lý xe');
        if (action === 'hide')
            run("UPDATE cars SET status='HIDDEN' WHERE id=?", car.id);
        else if (action === 'show')
            fail(409, 'Xe phải được quản trị viên duyệt lại trước khi hiển thị');
        else {
            const d = await body(req), a = isoDate(d.startAt), b = isoDate(d.endAt);
            if (Date.parse(b) <= Date.parse(a))
                fail(400, 'Khoảng bảo dưỡng không hợp lệ');
            try {
                run('INSERT INTO maintenance(car_id,start_at,end_at,reason) VALUES(?,?,?,?)', car.id, a, b, safeText(d.reason, 200) || 'Bảo dưỡng');
            }
            catch (e) {
                if (e.message.includes('OVERLAP'))
                    fail(409, 'Khoảng bảo dưỡng trùng chuyến thuê');
                throw e;
            }
        }
        adminAudit(u, `CAR_${action.toUpperCase()}`, car.id);
        return send(res, 200, {
            car: carData(carById(car.id), u)
        });
    }
    return false;
}
