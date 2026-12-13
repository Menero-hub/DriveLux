import { body, fail, send } from '../../../http/response.mjs';
import { accountRole, isOwnerOf } from '../../auth/service.mjs';
import { DAY } from '../../../config/runtime.mjs';
import { integer, safeText } from '../../../shared/validation.mjs';
import { run } from '../../../database/connection.mjs';
export async function handleBookingReviews({ req, res, method, id, action, u, b, car }) {
    if (method === 'POST' && action === 'review') {
        if (b.status !== 'COMPLETED')
            fail(409, 'Chỉ được đánh giá khi chuyến đã hoàn tất');
        if (accountRole(u) === 'ADMIN' || (u.id !== b.renter_id && !isOwnerOf(u, car)))
            fail(403, 'Không được đánh giá chuyến này');
        if (!b.completed_at || Date.now() - Date.parse(b.completed_at) > 7 * DAY)
            fail(409, 'Đã hết thời hạn đánh giá 7 ngày');
        const data = await body(req), rating = integer(data.rating), comment = safeText(data.comment, 1000);
        if (rating < 1 || rating > 5)
            fail(400, 'Điểm đánh giá phải từ 1 đến 5');
        try {
            run('INSERT INTO reviews(booking_id,author_id,car_id,rating,comment) VALUES(?,?,?,?,?)', id, u.id, b.car_id, rating, comment);
        }
        catch {
            fail(409, 'Đã đánh giá chuyến này');
        }
        return send(res, 201, {
            ok: true
        });
    }
    return false;
}
