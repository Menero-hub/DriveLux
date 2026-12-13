import argparse
import json
import mimetypes
import os
import posixpath
import re
import shutil
import socket
import subprocess
import tempfile
import time
from base64 import b64encode
from http.cookiejar import CookieJar
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener, urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[2]


def available_port():
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 0))
        return probe.getsockname()[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', default='test-results/browser')
    parser.add_argument('--chromium', default=shutil.which('chromium'))
    parser.add_argument('--bridge', action='store_true')
    args = parser.parse_args()
    output = Path(args.output).resolve()
    output.mkdir(parents=True, exist_ok=True)
    results, errors = [], []
    port = available_port()
    base = f'http://127.0.0.1:{port}'
    images, modules = {}, {}
    css = ''
    if args.bridge:
        for file in (ROOT / 'frontend/picture').rglob('*'):
            if file.is_file():
                key = '/' + file.relative_to(ROOT / 'frontend').as_posix()
                images[key] = f'data:{mimetypes.guess_type(file.name)[0]};base64,{b64encode(file.read_bytes()).decode()}'
        imports = re.findall(r"url\('./(.*?)'\)", (ROOT / 'frontend/css/main.css').read_text())
        css = '\n'.join((ROOT / 'frontend/css' / name).read_text() for name in imports)
        for old, new in images.items():
            css = css.replace(old, new)
        for file in (ROOT / 'frontend/js').rglob('*.js'):
            name = file.relative_to(ROOT / 'frontend/js').as_posix()
            source = re.sub(r"(from\s*['\"])(\.[^'\"]+)(['\"])", lambda match: match[1] + 'drivelux/' + posixpath.normpath(posixpath.join(posixpath.dirname(name), match[2])) + match[3], file.read_text())
            for old, new in images.items():
                source = source.replace(old, new)
            modules['drivelux/' + name] = 'const {location,history,fetch}=window.__previewEnvironment;\n' + source

    def record(name):
        results.append({'name': name, 'passed': True})
        print('PASS:', name, flush=True)

    def embed(value):
        if isinstance(value, dict):
            return {key: embed(item) for key, item in value.items()}
        if isinstance(value, list):
            return [embed(item) for item in value]
        return images.get(value, value) if isinstance(value, str) else value

    with tempfile.TemporaryDirectory(prefix='drivelux-ui-') as temporary:
        env = {**os.environ, 'PORT': str(port), 'DB_PATH': str(Path(temporary) / 'browser.sqlite'), 'NODE_ENV': 'test', 'ENABLE_DEMO_PAYMENTS': 'true'}
        subprocess.run(['node', 'tests/fixtures/prepare.mjs', env['DB_PATH']], cwd=ROOT, env=env, check=True)
        with open(Path(temporary) / 'server.log', 'w+') as log:
            child = subprocess.Popen(['node', 'backend/server.mjs'], cwd=ROOT, env=env, stdout=log, stderr=log)
            try:
                for _ in range(100):
                    if child.poll() is not None:
                        log.seek(0)
                        raise RuntimeError(log.read())
                    try:
                        if urlopen(base + '/api/health', timeout=1).status == 200:
                            break
                    except OSError:
                        time.sleep(0.1)
                else:
                    raise RuntimeError('Backend did not start')

                with sync_playwright() as playwright:
                    options = {'headless': True, 'args': ['--no-sandbox']}
                    if args.chromium:
                        options['executable_path'] = args.chromium
                    browser = playwright.chromium.launch(**options)

                    def new_page(width=1440, height=1000):
                        context = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1, is_mobile=width < 620, has_touch=width < 620)
                        context.route('https://fonts.googleapis.com/**', lambda route: route.abort())
                        context.route('https://fonts.gstatic.com/**', lambda route: route.abort())
                        page = context.new_page()
                        page.set_default_timeout(10000)
                        page.on('pageerror', lambda error: errors.append(str(error)))
                        if args.bridge:
                            opener = build_opener(HTTPCookieProcessor(CookieJar()))

                            def bridge(url, method='GET', payload=None):
                                if not url.startswith(('/api/', '/html/')):
                                    raise ValueError('Only local API and template requests are supported')
                                request = Request(base + url, data=payload.encode() if payload else None, method=method, headers={'Content-Type': 'application/json'})
                                try:
                                    response = opener.open(request, timeout=10)
                                except HTTPError as error:
                                    response = error
                                with response:
                                    text = response.read().decode()
                                    if url.startswith('/api/'):
                                        text = json.dumps(embed(json.loads(text)), ensure_ascii=False)
                                    else:
                                        for old, new in images.items():
                                            text = text.replace(old, new)
                                    return {'status': response.status, 'text': text, 'contentType': response.headers.get('content-type', 'text/plain')}

                            page.expose_function('__bridgeFetch', bridge)
                        return context, page

                    def load(page, path):
                        if not args.bridge:
                            page.goto(base + path, wait_until='domcontentloaded')
                            return
                        if getattr(page, '_drivelux_loaded', False):
                            page.evaluate("async path => { const mod=await import('drivelux/core/navigation.js'); mod.navigate(path); }", path)
                            return
                        page._drivelux_loaded = True
                        page.goto('about:blank')
                        page.set_content('<!doctype html><html lang="vi"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="' + base + '/"><style>' + css + '</style></head><body><div id="app"></div><div id="toast-region" aria-live="polite"></div><div id="dialog-root"></div></body></html>')
                        page.evaluate('''({sources,url}) => {
                            const u=new URL(url);
                            const location={pathname:u.pathname,search:u.search,hash:u.hash,origin:u.origin};
                            const history={pushState:(_state,_title,path)=>{const next=new URL(path,location.origin);Object.assign(location,{pathname:next.pathname,search:next.search,hash:next.hash});}};
                            const fetch=async(url,options={})=>{const result=await window.__bridgeFetch(url,options.method||'GET',options.body||null);return new Response(result.text,{status:result.status,headers:{'content-type':result.contentType}});};
                            window.__previewEnvironment={location,history,fetch};
                            const imports={};
                            for(const [name,source]of Object.entries(sources))imports[name]=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
                            const map=document.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports});document.head.append(map);
                            const entry=document.createElement('script');entry.type='module';entry.textContent="import 'drivelux/main.js';";document.body.append(entry);
                        }''', {'sources': modules, 'url': base + path})

                    def current_path(page):
                        return page.evaluate('window.__previewEnvironment?.location.pathname || location.pathname')

                    def api_json(page, path):
                        return page.evaluate('async path => (await (window.__previewEnvironment?.fetch || fetch)(path)).json()', path)

                    def no_overflow(page):
                        assert page.evaluate('document.documentElement.scrollWidth-window.innerWidth') <= 1

                    def wait_images(page, selector):
                        page.wait_for_function('(selector)=>{const images=[...document.querySelectorAll(selector)];return images.length>0&&images.every(image=>image.complete&&image.naturalWidth>0);}', arg=selector)

                    def open_login(page):
                        expect(page.locator('.site-header')).to_be_visible()
                        button = page.locator('.nav-actions [data-action="login"]')
                        if button.is_visible():
                            button.click()
                        else:
                            page.locator('[data-action="mobile-menu"]').click()
                            page.locator('.mobile-nav [data-action="login"]').click()
                        expect(page.locator('form[data-form="login"]')).to_be_visible()

                    def login(page, email, password='Admin@123456'):
                        load(page, '/')
                        open_login(page)
                        page.locator('form[data-form="login"] [name="email"]').fill(email)
                        page.locator('form[data-form="login"] [name="password"]').fill(password)
                        page.locator('form[data-form="login"] button[type="submit"]').click()
                        expect(page.locator('.portal-main')).to_be_visible()

                    context, page = new_page()
                    load(page, '/')
                    expect(page.locator('.hero')).to_be_visible()
                    expect(page.locator('.car-card')).to_have_count(6)
                    wait_images(page, '.car-card img')
                    page.screenshot(path=str(output / 'DriveLux_v1.6_Home.png'), full_page=False)
                    no_overflow(page)
                    record('Desktop homepage and six featured vehicle covers')
                    open_login(page)
                    expect(page.locator('[data-action="demo-login"]')).to_have_count(0)
                    page.screenshot(path=str(output / 'DriveLux_v1.6_Login.png'))
                    page.locator('.modal [data-action="register"]').click()
                    expect(page.locator('[name="accountType"]')).to_have_count(0)
                    expect(page.locator('form[data-form="register"] [name="phone"]')).to_have_attribute('required', '')
                    record('Manual login only; public registration requires phone and has no role selector')
                    load(page, '/cars')
                    expect(page.locator('.car-card')).to_have_count(8)
                    wait_images(page, '.car-card img')
                    page.screenshot(path=str(output / 'DriveLux_v1.6_Vehicles.png'), full_page=True)
                    page.locator('form[data-form="filters"] [name="city"]').select_option('Hà Nội')
                    page.locator('form[data-form="filters"] button[type="submit"]').click()
                    expect(page.locator('.car-card')).to_have_count(4)
                    no_overflow(page)
                    record('Vehicle listing and Hanoi filtering work after module extraction')
                    for car_id, name in [(1, 'Toyota'), (2, 'Mazda'), (3, 'VinFast'), (4, 'Mercedes'), (5, 'Hyundai'), (6, 'Honda'), (7, 'Kia'), (8, 'BMW')]:
                        load(page, f'/cars/{car_id}')
                        count = 2 if car_id == 2 else 3
                        expect(page.locator('.gallery-image')).to_have_count(count)
                        wait_images(page, '.gallery-image img')
                        page.locator('.gallery-image').first.click()
                        expect(page.locator('#gallery-counter')).to_have_text(f'1 / {count}')
                        page.locator('[data-action="gallery-next"]').click()
                        expect(page.locator('#gallery-counter')).to_have_text(f'2 / {count}')
                        page.keyboard.press('ArrowLeft')
                        expect(page.locator('#gallery-counter')).to_have_text(f'1 / {count}')
                        page.keyboard.press('Escape')
                        expect(page.locator('.modal')).to_have_count(0)
                        no_overflow(page)
                        if car_id in [4, 7, 8]:
                            page.screenshot(path=str(output / f'DriveLux_v1.6_{name}.png'), full_page=True)
                        record(f'{name}: {count} images load; lightbox next/previous/Escape work')
                    context.close()

                    for role, email in [('RENTER', 'renter@demo.test'), ('OWNER', 'owner@demo.test'), ('ADMIN', 'admin@drivelux.local')]:
                        context, page = new_page()
                        login(page, email)
                        assert api_json(page, '/api/auth/me')['user']['role'] == role
                        links = page.locator('.site-header a[href="/owner?tab=new"]')
                        expect(links).to_have_count(1 if role == 'OWNER' else 0)
                        page.locator('.site-header .nav-account').click()
                        expect(page.locator('form[data-form="profile"]')).to_be_visible()
                        full_name = f'QA {role} Profile'
                        page.locator('form[data-form="profile"] [name="fullName"]').fill(full_name)
                        page.locator('form[data-form="profile"] [name="phone"]').fill('0987123456')
                        page.locator('form[data-form="profile"] button[type="submit"]').click()
                        expect(page.locator('.toast').last).to_contain_text('Đã cập nhật hồ sơ')
                        load(page, '/account?tab=profile')
                        expect(page.locator('form[data-form="profile"] [name="fullName"]')).to_have_value(full_name)
                        expect(page.locator('form[data-form="profile"] [name="phone"]')).to_have_value('0987123456')
                        if role == 'ADMIN':
                            page.screenshot(path=str(output / 'DriveLux_v1.6_Admin_Profile.png'), full_page=True)
                        page.locator('[data-action="password"]').click()
                        page.locator('[name="currentPassword"]').fill('Admin@123456')
                        page.locator('[name="newPassword"]').fill('ProfilePass@2026')
                        page.locator('form[data-form="password"] button[type="submit"]').click()
                        expect(page.locator('.modal')).to_have_count(0)
                        expect(page.locator('.hero')).to_be_visible()
                        login(page, email, password='ProfilePass@2026')
                        page.locator('.site-header .nav-account').click()
                        page.locator('[data-action="password"]').click()
                        page.locator('[name="currentPassword"]').fill('ProfilePass@2026')
                        page.locator('[name="newPassword"]').fill('Admin@123456')
                        page.locator('form[data-form="password"] button[type="submit"]').click()
                        expect(page.locator('.hero')).to_be_visible()
                        record(f'{role}: login, correct menu, own profile save/reload and password change')
                        context.close()

                    context, page = new_page()
                    login(page, 'renter@demo.test')
                    load(page, '/owner')
                    expect(page.locator('form[data-form="owner-enrollment"]')).to_be_visible()
                    load(page, '/admin')
                    expect(page.get_by_role('heading', name='Không có quyền truy cập')).to_be_visible()
                    load(page, '/cars/6')
                    expect(page.locator('#booking-submit')).to_be_enabled()
                    page.locator('#booking-submit').click()
                    expect(page.locator('.booking-detail-hero')).to_be_visible()
                    old_id = current_path(page).split('/')[-1]
                    page.locator('[data-action="cancel-booking"]').click()
                    page.locator('form[data-form="cancel-booking"] [name="reason"]').fill('Kiểm tra đặt lại sau khi tách module')
                    page.locator('form[data-form="cancel-booking"] button[type="submit"]').click()
                    page.get_by_role('link', name=re.compile('Đặt lại xe')).first.click()
                    expect(page.locator('form[data-form="book"]')).to_have_attribute('data-rebook', old_id)
                    expect(page.locator('#booking-submit')).to_be_enabled()
                    page.locator('#booking-submit').click()
                    expect(page.locator('.booking-detail-hero')).to_be_visible()
                    new_id = current_path(page).split('/')[-1]
                    assert old_id != new_id
                    assert api_json(page, f'/api/bookings/{old_id}')['booking']['status'] == 'CANCELLED'
                    page.locator('[data-action="checkout-payment"]').click()
                    page.locator('input[name="timing"][value="AT_PICKUP"]').check()
                    page.locator('form[data-form="payment-choice"] button[type="submit"]').click()
                    expect(page.locator('.booking-detail-hero')).to_contain_text('Đã xác nhận')
                    record('Renter sees owner enrollment but not admin; booking cancellation, rebooking and payment still work')
                    context.close()

                    context, page = new_page()
                    login(page, 'admin@drivelux.local')
                    for tab, selector in [('overview', '.stats-grid'), ('cars', '.data-table'), ('users', '.data-table'), ('settings', 'form[data-form="settings"]'), ('audit', '.data-table')]:
                        page.evaluate("async path => { const mod=await import(window.__previewEnvironment ? 'drivelux/core/navigation.js' : '/js/core/navigation.js'); mod.navigate(path); }", '/admin?tab=' + tab)
                        expect(page.locator(selector).first).to_be_visible()
                    record('Admin overview, fleet, users, settings and audit screens render')
                    context.close()

                    for width in [390, 320]:
                        context, page = new_page(width, 844)
                        load(page, '/')
                        expect(page.locator('.hero')).to_be_visible()
                        open_login(page)
                        expect(page.locator('[data-action="demo-login"]')).to_have_count(0)
                        no_overflow(page)
                        page.screenshot(path=str(output / f'DriveLux_v1.6_Mobile_Login_{width}.png'))
                        load(page, '/cars/7')
                        expect(page.locator('.gallery-image')).to_have_count(3)
                        wait_images(page, '.gallery-image img')
                        no_overflow(page)
                        if width == 390:
                            page.screenshot(path=str(output / 'DriveLux_v1.6_Mobile_Kia.png'), full_page=True)
                        page.locator('.gallery-image').first.click()
                        page.locator('[data-action="gallery-next"]').click()
                        expect(page.locator('#gallery-counter')).to_have_text('2 / 3')
                        no_overflow(page)
                        record(f'Mobile {width}px: manual login, three-photo layout and gallery navigation')
                        context.close()
                    assert not errors, errors
                    record('No uncaught JavaScript errors in tested interactions')
                    browser.close()
            except Exception as error:
                results.append({'name': 'Interrupted check', 'passed': False, 'error': str(error)})
                raise
            finally:
                child.terminate()
                child.wait(timeout=5)
                report = {'mode': 'native ES modules rendered offline with local HTTP API/template bridge' if args.bridge else 'direct HTTP Chromium', 'passed': sum(item['passed'] for item in results), 'checks': results, 'pageErrors': errors, 'externalFontsTested': False}
                (output / 'BROWSER_RESULTS_v1.6.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
                log.seek(0)
                (output / 'server.log').write_text(log.read())
    print(json.dumps({'passed': len(results), 'output': str(output)}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
