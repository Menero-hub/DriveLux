import { airportSection } from '../airports/index.js';
import { renderHero } from './hero.js';
import { mountHeroCarousel } from '../../components/hero-carousel.js';
import { mountScrollReveal } from '../../components/scroll-reveal.js';
import { renderTemplate } from '../../core/templates.js';
import { icon } from '../../shared/icons.js';
import { state } from '../../core/state.js';
import { esc } from '../../shared/format.js';
import { nextDate } from '../../shared/datetime.js';
import { api } from '../../core/api.js';
import { link } from '../../components/navigation.js';
import { carCard } from '../../components/vehicle-card.js';
export function homeSearch() {
    return renderTemplate("pages/home/home-search", {
        "iconPin": (icon('pin', 16)), "content02": (state.meta.cities.map(c => `<option>${esc(c)}</option>`).join('')), "iconCalendar": (icon('calendar', 16)), "nextDateContent": (nextDate(0)), "nextDateContent5": (nextDate(1)), "iconClock": (icon('clock', 16)), "iconCalendar7": (icon('calendar', 16)), "nextDateContent8": (nextDate(0)), "nextDateContent9": (nextDate(3)), "iconClock10": (icon('clock', 16)), "iconSearch": (icon('search', 17))
    });
}
export async function homePage() {
    const [{cars},airports]=await Promise.all([api('/api/cars?limit=6'),airportSection()]);
    const cats = [
        [
            'SUV', 'SUV & Crossover'
        ], [
            'Sedan', 'Sedan lịch lãm'
        ], [
            '7 chỗ', 'Xe gia đình'
        ], [
            'Hạng sang', 'Hạng sang'
        ], [
            'Xe điện', 'Xe điện'
        ]
    ];
    return renderTemplate("pages/home/home-page", {
        "airportContent": airports,
        "heroContent": renderHero(state.user?.role === 'OWNER'),
        "homeSearchContent": (homeSearch()), "iconShield6": (icon('shield', 19)), "iconCard": (icon('card', 19)), "iconCalendar": (icon('calendar', 19)), "iconUsers": (icon('users', 19)), "linkContent10": (link('/cars', `Xem tất cả xe ${icon('arrow', 17)}`, 'text-link')), "content11": (cats.map(([id, name]) => link(`/cars?category=${encodeURIComponent(id)}`, `<div class="icon-circle">${icon('car', 28)}</div><strong>${name}</strong><span>Khám phá xe ${icon('arrow', 12)}</span>`, 'category-tile')).join('')), "linkContent12": (link('/cars', `Khám phá tất cả ${icon('arrow', 17)}`, 'text-link')), "content13": (cars.map(carCard).join('')), "linkContent14": (link('/cars', `Bắt đầu hành trình ${icon('arrow', 16)}`, 'btn btn-dark')), "iconShield15": (icon('shield', 30)), "iconCard16": (icon('card', 30)), "iconCalendar17": (icon('calendar', 30)), "iconUsers18": (icon('users', 30)), "content19": ([
            [
                '01', 'Chọn chiếc xe phù hợp', 'Duyệt theo địa điểm, loại xe và nhu cầu của chuyến đi.'
            ], [
                '02', 'Lựa chọn thời gian', 'Chọn thời điểm nhận và trả xe để xem tổng chi phí.'
            ], [
                '03', 'Xác nhận đặt xe', 'Gửi yêu cầu, nhận phản hồi từ chủ xe và hoàn tất thanh toán.'
            ], [
                '04', 'Bắt đầu hành trình', 'Hai bên đối chiếu giấy tờ và lập biên bản khi giao nhận.'
            ]
        ].map((x, i) => `<div class="step-card"><div class="step-num">${x[0]}</div><h3>${x[1]}</h3><p>${x[2]}</p>${i < 3 ? `<div class="step-arrow">${icon('arrow', 20)}</div>` : ''}</div>`).join('')), "content20": (`<section class="section" style="padding-top:15px"><div class="container"><div class="owner-promo"><div class="owner-promo-content"><span class="eyebrow">DÀNH CHO CHỦ XE</span><h2>Biến xe nhàn rỗi thành cơ hội mới.</h2><p>Đăng xe, chủ động đặt giá, kiểm soát lịch trống và quản lý yêu cầu thuê xe trên một nền tảng duy nhất.</p>${link('/owner', `Tìm hiểu dành cho chủ xe ${icon('arrow', 17)}`, 'btn btn-primary')}</div><div class="promo-art"><img src="/picture/branding/hero.webp" alt="Hình minh họa xe" /><div class="promo-badge">${icon('circleCheck', 17)} Quản lý xe dễ dàng</div></div></div></div></section>`), "content21": ([
            [
                'Tôi cần gì để thuê xe?', 'Khách cần có tài khoản đã được xác minh và giấy phép lái xe còn hiệu lực.'
            ], [
                'Khi nào tôi được xác nhận đặt xe?', 'Xe đặt nhanh chuyển thẳng sang chờ thanh toán. Xe thường cần chủ xe chấp nhận trong tối đa 2 giờ.'
            ], [
                'Có thể hủy chuyến không?', 'Có. Mức hoàn tiền được tính dựa trên thời điểm hủy theo chính sách hiển thị trong đơn thuê.'
            ]
        ].map(([q, a]) => `<div class="portal-card"><h3>${q}</h3><p class="muted" style="font-size:12px;line-height:1.8">${a}</p></div>`).join(''))
    });
}

export function mountHomePage(scope) {
    const disposeHero = mountHeroCarousel(scope.querySelector('[data-hero-carousel]'));
    const disposeReveal = mountScrollReveal(scope);
    return () => { disposeHero(); disposeReveal(); };
}
