import { renderTemplate } from '../core/templates.js';
import { link } from './navigation.js';
import { esc, imageCar, money } from '../shared/format.js';
import { state } from '../core/state.js';
import { icon } from '../shared/icons.js';
export function carCard(car, search = null) {
    const params=new URLSearchParams();
    if(search instanceof URLSearchParams) for(const key of ['start','end','airport']) if(search.get(key)) params.set(key,search.get(key));
    const href=`/cars/${car.id}`+(params.size?'?'+params.toString():'');
    return renderTemplate("components/vehicle-card/car-card", {
        "linkContent": (link(href, `<img loading="lazy" src="${imageCar(car)}" alt="${esc(car.brand + ' ' + car.model)}" />`)), "content02": (car.instantBook ? 'Đặt nhanh' : 'Chủ xe xác nhận'), "content03": (!state.user || state.user.role === 'RENTER' ? `<button class="favorite-btn ${car.isFavorite ? 'favorited' : ''}" data-action="favorite" data-id="${car.id}" title="Lưu xe yêu thích" aria-label="Lưu xe yêu thích">${icon('heart', 18)}</button>` : ''), "escContent": (esc(car.category)), "carYear": (car.year), "iconStar": (icon('star', 12)), "content07": (car.rating ? `${car.rating} (${car.reviews})` : 'Mới trên sàn'), "escContent8": (esc(car.brand)), "escContent9": (esc(car.model)), "iconPin": (icon('pin', 13)), "escContent11": (esc(car.location)), "iconUsers": (icon('users', 14)), "carSeats": (car.seats), "iconGearbox": (icon('gearbox', 14)), "escContent15": (esc(car.transmission)), "iconFuel": (icon('fuel', 14)), "escContent17": (esc(car.fuel)), "moneyContent": (money(car.priceDay)), "linkContent19": (link(href, `Chi tiết ${icon('arrow', 14)}`, 'btn btn-outline btn-small'))
    });
}
