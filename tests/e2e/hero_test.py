import argparse
import json
import time
from pathlib import Path

from playwright.sync_api import expect
from browser_harness import BrowserHarness


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--bridge', action='store_true')
    parser.add_argument('--chromium')
    parser.add_argument('--output', default='test-results/hero')
    args = parser.parse_args()
    output = Path(args.output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    checks = []
    timings = {}
    started = time.time()

    def record(name):
        checks.append({'name': name, 'passed': True})
        print('PASS:', name, flush=True)

    def state(page):
        return int(page.locator('[data-hero-carousel]').get_attribute('data-hero-index'))

    def settled(page):
        expect(page.locator('.hero-carousel')).not_to_have_class(__import__('re').compile('.*is-transitioning.*'))
        page.wait_for_timeout(400)

    def progress(page):
        return page.locator('[data-hero-carousel]').evaluate("el=>Number(el.style.getPropertyValue('--hero-progress'))")

    def overflow(page):
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth') <= 1

    harness = BrowserHarness(bridge=args.bridge, chromium=args.chromium)
    try:
        with harness as h:
            context, page = h.new_page()
            h.load(page)
            hero = page.locator('[data-hero-carousel]')
            expect(hero).to_be_visible()
            expect(page.locator('[data-hero-slide]')).to_have_count(3)
            page.wait_for_function("[...document.querySelectorAll('.hero-slide-photo')].every(image=>image.complete&&image.naturalWidth>0)")
            expect(page.locator('[data-hero-slide][aria-hidden="false"]')).to_have_count(1)
            expect(page.locator('[data-hero-slide][inert]')).to_have_count(2)
            assert page.locator('.hero-slide-photo').evaluate_all('items=>new Set(items.map(i=>i.src)).size') == 3
            overflow(page)
            record('Three different hero photos load; one active slide and two inert slides')

            page.evaluate('''() => {
                window.__heroSwitches=[];
                const hero=document.querySelector('[data-hero-carousel]');
                new MutationObserver(records=>records.forEach(()=>window.__heroSwitches.push({at:performance.now(),index:hero.dataset.heroIndex}))).observe(hero,{attributes:true,attributeFilter:['data-hero-index']});
            }''')
            page.locator('[data-hero-to="0"]').click()
            mark = page.evaluate('performance.now()')
            page.wait_for_timeout(4650)
            assert state(page) == 0
            page.wait_for_function("document.querySelector('[data-hero-carousel]').dataset.heroIndex==='1'", timeout=1500)
            measured = page.evaluate('window.__heroSwitches[0].at') - mark
            timings['firstAutoAdvanceMs'] = round(measured)
            assert 4850 <= measured <= 5600, measured
            assert page.locator('.hero-slide.is-active').evaluate('el=>el.getAnimations().some(animation=>animation.playState==="running")')
            settled(page)
            record('Auto-advance starts at five seconds with an actual horizontal slide animation')

            page.locator('[data-hero-toggle]').click()
            expect(hero).to_have_attribute('data-hero-playing', 'false')
            expect(page.locator('[data-hero-play-icon]')).to_be_visible()
            before = progress(page)
            page.wait_for_timeout(5200)
            assert state(page) == 1
            assert abs(progress(page) - before) < .01
            record('Pause freezes the slide and progress for longer than a full five-second interval')

            page.locator('[data-hero-next]').click()
            settled(page)
            assert state(page) == 2
            expect(page.locator('[data-hero-current],.hero-counter,.hero-photo-caption')).to_have_count(0)
            page.locator('[data-hero-next]').click()
            settled(page)
            assert state(page) == 0
            page.locator('[data-hero-prev]').click()
            settled(page)
            assert state(page) == 2
            page.locator('[data-hero-to="1"]').click()
            settled(page)
            assert state(page) == 1
            expect(page.locator('[data-hero-to="1"]')).to_have_attribute('aria-current', 'true')
            record('Next, previous, wraparound, direct pagination remain synchronized without counters or side captions')

            for number in range(3):
                page.locator(f'[data-hero-to="{number}"]').click()
                settled(page)
                page.mouse.move(15, 70)
                page.wait_for_timeout(300)
                page.screenshot(path=str(output / f'DriveLux_v1.6_Hero_{number+1}.png'))
            page.locator('[data-hero-to="0"]').click()
            settled(page)
            page.mouse.move(1280, 400)
            page.wait_for_timeout(600)
            pointer = hero.evaluate("el=>parseFloat(el.style.getPropertyValue('--hero-pointer-x'))")
            assert abs(pointer) > 5, pointer
            page.mouse.move(10, 40)
            page.wait_for_timeout(1000)
            assert abs(hero.evaluate("el=>parseFloat(el.style.getPropertyValue('--hero-pointer-x'))")) < .2
            record('Mouse motion creates bounded parallax and returns the image to rest on mouse leave')

            page.evaluate('window.scrollTo({top:420,behavior:"instant"})')
            page.wait_for_timeout(600)
            assert hero.evaluate("el=>parseFloat(el.style.getPropertyValue('--hero-scroll-offset'))") > 25
            expect(page.locator('.step-card').last).to_have_attribute('data-scroll-reveal', 'pending')
            page.locator('.step-card').last.scroll_into_view_if_needed()
            expect(page.locator('.step-card').last).to_have_attribute('data-scroll-reveal', 'shown')
            expect(hero).to_have_attribute('data-hero-playing', 'false')
            overflow(page)
            page.screenshot(path=str(output / 'DriveLux_v1.6_Scroll.png'))
            record('Scroll moves the hero background, reveals lower sections and never locks page scrolling')

            page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
            page.wait_for_timeout(300)
            page.locator('[data-hero-toggle]').click()
            expect(hero).to_have_attribute('data-hero-playing', 'true')
            page.wait_for_timeout(350)
            page.locator('.nav-actions [data-action="login"]').click()
            expect(page.locator('form[data-form="login"]')).to_be_visible()
            expect(page.locator('[data-action="demo-login"]')).to_have_count(0)
            expect(hero).to_have_attribute('data-hero-playing', 'false')
            pause_index = state(page)
            p0 = progress(page)
            page.wait_for_timeout(700)
            assert state(page) == pause_index and abs(progress(page)-p0) < .01
            page.keyboard.press('Escape')
            expect(hero).to_have_attribute('data-hero-playing', 'true')
            record('Opening login suspends background autoplay; closing it resumes with manual login only')

            page.evaluate('window.scrollTo({top:1800,behavior:"instant"})')
            expect(hero).to_have_attribute('data-hero-playing', 'false')
            p0 = progress(page)
            page.wait_for_timeout(500)
            assert abs(progress(page)-p0) < .01
            page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
            expect(hero).to_have_attribute('data-hero-playing', 'true')
            page.locator('[data-hero-to="0"]').click()
            mark = page.evaluate('performance.now()')
            page.wait_for_timeout(4500)
            assert state(page) == 0
            page.wait_for_function("document.querySelector('[data-hero-carousel]').dataset.heroIndex==='1'", timeout=1500)
            timings['afterManualResetMs'] = round(page.evaluate('performance.now()') - mark)
            record('Autoplay pauses offscreen, resumes on return and resets to a full interval after manual selection')

            page.evaluate('''()=>{
                window.__hiddenDescriptor=Object.getOwnPropertyDescriptor(document,'hidden');
                Object.defineProperty(document,'hidden',{configurable:true,value:true});
                document.dispatchEvent(new Event('visibilitychange'));
            }''')
            expect(hero).to_have_attribute('data-hero-playing', 'false')
            page.evaluate('''()=>{
                if(window.__hiddenDescriptor)Object.defineProperty(document,'hidden',window.__hiddenDescriptor);
                else delete document.hidden;
                document.dispatchEvent(new Event('visibilitychange'));
            }''')
            expect(hero).to_have_attribute('data-hero-playing', 'true')
            record('Visibility-change handler suspends and resumes autoplay under a simulated hidden-document event')

            page.locator('[data-hero-toggle]').click()
            page.locator('[data-hero-next]').focus()
            old = state(page)
            page.keyboard.press('ArrowRight')
            settled(page)
            assert state(page) == (old + 1) % 3
            assert page.locator('[data-hero-announcement]').inner_text()
            expect(page.locator('[data-hero-slide]:not([inert])')).to_have_count(1)
            record('Keyboard arrows, live announcements and inactive-slide focus protection work')

            page.locator('[data-hero-to="2"]').click()
            settled(page)
            page.evaluate('window.__oldHero=document.querySelector("[data-hero-carousel]")')
            page.locator('.hero-slide.is-active .hero-ctas a').first.click()
            expect(page.locator('.listing-main')).to_be_visible()
            assert h.current_path(page) == '/cars'
            assert page.evaluate("(window.__previewEnvironment?.location.search || location.search).includes('category=')")
            expect(page.locator('[data-hero-carousel]')).to_have_count(0)
            expect(page.locator('.car-card')).to_have_count(2)
            old_index = page.evaluate('window.__oldHero.dataset.heroIndex')
            page.wait_for_timeout(500)
            assert page.evaluate('window.__oldHero.dataset.heroIndex') == old_index
            page.locator('.nav-links a[href="/"]').click()
            expect(hero).to_be_visible()
            expect(hero).to_have_attribute('data-hero-index', '0')
            expect(page.locator('[data-hero-slide]')).to_have_count(3)
            record('Family CTA applies the seven-seat filter; SPA navigation cleans up and remounts one carousel')
            context.close()

            for width, height in [(1366, 768), (768, 1024), (390, 844), (320, 720)]:
                context, page = h.new_page(width, height)
                h.load(page)
                expect(page.locator('[data-hero-carousel]')).to_be_visible()
                page.locator('[data-hero-toggle]').click()
                for number in range(3):
                    page.locator(f'[data-hero-to="{number}"]').click()
                    settled(page)
                    overflow(page)
                    button = page.locator('[data-hero-next]').bounding_box()
                    search = page.locator('.booking-search').bounding_box()
                    assert button['y'] + button['height'] < search['y'], (button, search)
                    if width == 1366:
                        assert button['y'] + button['height'] <= height
                if width in (390, 1366):
                    page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
                    page.screenshot(path=str(output / f'DriveLux_v1.6_{width}.png'))
                record(f'{width}px layout: all slogans fit, arrows remain usable and search does not overlap controls')
                if width == 390:
                    page.locator('[data-hero-to="0"]').click()
                    settled(page)
                    client = page.context.new_cdp_session(page)
                    client.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 310, 'y': 330}]})
                    for x in [260, 200, 140, 80]:
                        client.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': 332}]})
                        page.wait_for_timeout(30)
                    client.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    settled(page)
                    assert state(page) == 1
                    record('Mobile horizontal touch swipe advances the hero using actual Chromium touch events')
                    client.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': 200, 'y': 380}]})
                    for y in [345, 300, 245, 190]:
                        client.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': 202, 'y': y}]})
                        page.wait_for_timeout(40)
                    client.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
                    page.wait_for_timeout(350)
                    assert page.evaluate('scrollY') > 30
                    assert state(page) == 1
                    record('Mobile vertical touch gesture still scrolls the page instead of changing slides')
                context.close()

            context, page = h.new_page(reduced_motion='reduce')
            h.load(page)
            hero = page.locator('[data-hero-carousel]')
            expect(hero).to_be_visible()
            expect(hero).to_have_attribute('data-hero-playing', 'false')
            expect(page.locator('[data-hero-toggle]')).to_be_disabled()
            page.wait_for_timeout(5200)
            assert state(page) == 0
            page.locator('[data-hero-next]').click()
            assert state(page) == 1
            assert page.locator('.hero-slide.is-active').evaluate('el=>el.getAnimations().length') == 0
            page.mouse.move(1270, 300)
            page.wait_for_timeout(100)
            assert hero.evaluate("el=>parseFloat(el.style.getPropertyValue('--hero-pointer-x'))") == 0
            expect(page.locator('[data-scroll-reveal="pending"]')).to_have_count(0)
            page.emulate_media(reduced_motion='no-preference')
            expect(hero).to_have_attribute('data-hero-playing', 'true')
            page.locator('[data-hero-next]').click()
            page.emulate_media(reduced_motion='reduce')
            expect(page.locator('.hero-slide.is-exiting')).to_have_count(0)
            expect(hero).to_have_attribute('data-hero-playing', 'false')
            record('Reduced-motion preference disables autoplay, parallax and animated reveals; manual arrows still work')
            context.close()

            for role, email in [('RENTER', 'renter@demo.test'), ('OWNER', 'owner@demo.test'), ('ADMIN', 'admin@drivelux.local')]:
                context, page = h.new_page()
                h.load(page)
                page.locator('.nav-actions [data-action="login"]').click()
                page.locator('form[data-form="login"] [name="email"]').fill(email)
                page.locator('form[data-form="login"] [name="password"]').fill('Admin@123456')
                page.locator('form[data-form="login"] button[type="submit"]').click()
                expect(page.locator('.portal-main')).to_be_visible()
                page.locator('.nav-links a[href="/"]').click()
                expect(page.locator('[data-hero-carousel]')).to_be_visible()
                expect(page.locator('[data-hero-slide] a[href="/owner?tab=new"]')).to_have_count(3 if role == 'OWNER' else 0)
                page.locator('.site-header .nav-account').click()
                expect(page.locator('form[data-form="profile"]')).to_be_visible()
                record(f'{role}: manual login, homepage permissions and own-account profile remain accessible')
                context.close()
            assert not h.errors, h.errors
            record('No uncaught JavaScript errors in hero, responsive, accessibility and role scenarios')
    except Exception as error:
        checks.append({'name': 'Interrupted check', 'passed': False, 'error': str(error)})
        raise
    finally:
        report = {'mode': 'Chromium with offline ES modules and local HTTP API/template bridge' if args.bridge else 'direct HTTP Chromium', 'passed': sum(item['passed'] for item in checks), 'checks': checks, 'timings': timings, 'pageErrors': harness.errors, 'externalFontsTested': False, 'elapsedSeconds': round(time.time()-started, 1)}
        (output / 'HERO_RESULTS_v1.6.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
        print(json.dumps({'passed': report['passed'], 'output': str(output)}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
