import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { heroSlides, heroSettings } from '../../frontend/js/pages/home/hero-slides.js';
import { templateManifest } from '../../frontend/js/core/template-manifest.js';

const frontend = resolve(import.meta.dirname, '../../frontend');

test('Hero has three distinct locally available photographs and complete Vietnamese copy', () => {
    assert.equal(heroSlides.length, 3);
    assert.equal(new Set(heroSlides.map(slide => slide.id)).size, 3);
    assert.equal(new Set(heroSlides.map(slide => slide.image)).size, 3);
    for (const slide of heroSlides) {
        assert.ok(slide.image.startsWith('/picture/'));
        assert.ok(existsSync(resolve(frontend, '.' + slide.image)));
        assert.equal(slide.title.length, 3);
        assert.ok(slide.title.every(line => typeof line === 'string' && line.trim()));
        for (const key of ['eyebrow', 'description', 'cta', 'caption', 'imageAlt']) assert.ok(slide[key].trim());
        const target = new URL(slide.href, 'http://localhost');
        assert.equal(target.origin, 'http://localhost');
        assert.equal(target.pathname, '/cars');
        const image = readFileSync(resolve(frontend, '.' + slide.image));
        assert.equal(image.subarray(8, 12).toString(), 'WEBP');
    }
    assert.equal(heroSlides[0].title.join(' '), 'Mỗi hành trình, một trải nghiệm đáng nhớ.');
    assert.equal(new URL(heroSlides[2].href, 'http://localhost').searchParams.get('category'), '7 chỗ');
});

test('Hero interval is five seconds and accessible templates are included in the manifest', () => {
    assert.equal(heroSettings.interval, 5000);
    assert.ok(heroSettings.transitionDuration > 0 && heroSettings.transitionDuration < heroSettings.interval);
    assert.ok(templateManifest.includes('pages/home/hero-carousel'));
    assert.ok(templateManifest.includes('pages/home/hero-slide'));
    const carousel = readFileSync(resolve(frontend, 'html/pages/home/hero-carousel.html'), 'utf8');
    for (const control of ['data-hero-next', 'data-hero-prev', 'data-hero-toggle']) assert.ok(carousel.includes(control));
    assert.ok(carousel.includes('aria-live="polite"'));
    const slide = readFileSync(resolve(frontend, 'html/pages/home/hero-slide.html'), 'utf8');
    assert.ok(slide.includes('{{inert}}'));
    assert.ok(slide.includes('aria-hidden="{{ariaHidden}}"'));
});
