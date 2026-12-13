export function mountScrollReveal(scope) {
    const elements = [...scope.querySelectorAll('.trust-band, .section-header, .category-tile, .car-card, .why-layout > div:first-child, .why-card, .step-card, .owner-promo, #faq .portal-card')];
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.dataset.scrollReveal = 'shown';
            observer.unobserve(entry.target);
        }
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    elements.forEach((element, index) => {
        element.style.setProperty('--reveal-delay', `${(index % 4) * 45}ms`);
        if (reduced.matches || element.getBoundingClientRect().top < window.innerHeight - 24) {
            element.dataset.scrollReveal = 'shown';
        } else {
            element.dataset.scrollReveal = 'pending';
            observer.observe(element);
        }
    });
    function showAll() {
        if (!reduced.matches) return;
        observer.disconnect();
        elements.forEach(element => { element.dataset.scrollReveal = 'shown'; });
    }
    reduced.addEventListener('change', showAll);
    return () => {
        observer.disconnect();
        reduced.removeEventListener('change', showAll);
    };
}
