import { renderTemplate } from '../../core/templates.js';
import { esc } from '../../shared/format.js';
import { icon } from '../../shared/icons.js';
import { link } from '../../components/navigation.js';
import { heroSlides } from './hero-slides.js';

export function renderHero(isOwner) {
    const ownerCta = isOwner ? link('/owner?tab=new', 'Đăng xe cho thuê', 'btn btn-outline') : '';
    const slides = heroSlides.map((slide, index) => renderTemplate('pages/home/hero-slide', {
        slideId: slide.id,
        theme: slide.theme,
        activeClass: index === 0 ? 'is-active' : '',
        slideLabel: `${index + 1} / ${heroSlides.length}: ${esc(slide.label)}`,
        ariaHidden: index === 0 ? 'false' : 'true',
        inert: index === 0 ? '' : 'inert',
        image: esc(slide.image),
        imageAlt: esc(slide.imageAlt),
        imageWidth: slide.imageWidth,
        imageHeight: slide.imageHeight,
        priority: index === 0 ? 'high' : 'low',
        headingTag: index === 0 ? 'h1' : 'h2',
        eyebrow: esc(slide.eyebrow),
        title1: esc(slide.title[0]),
        title2: esc(slide.title[1]),
        title3: esc(slide.title[2]),
        description: esc(slide.description),
        primaryCta: link(slide.href, `${esc(slide.cta)} ${icon('arrow', 18)}`, 'btn btn-primary'),
        ownerCta,
        shieldIcon: icon('shield', 17),
        checkIcon: icon('check', 17),
        caption: esc(slide.caption)
    })).join('');
    const pagination = heroSlides.map((slide, index) => `<button type="button" class="hero-page ${index === 0 ? 'is-current' : ''}" data-hero-to="${index}" aria-label="Xem bìa ${index + 1}: ${esc(slide.label)}" aria-controls="hero-slide-${slide.id}" aria-current="${index === 0 ? 'true' : 'false'}"><span class="hero-page-track" aria-hidden="true"><span class="hero-page-fill"></span></span></button>`).join('');
    return renderTemplate('pages/home/hero-carousel', { slides, pagination, arrowIcon: icon('arrow', 20) });
}
