"""Verify the real clean startup, public sign-up and manual admin login."""
import argparse
from playwright.sync_api import expect
from browser_harness import BrowserHarness


def get(page, url):
    return page.evaluate('async url => (await (window.__previewEnvironment?.fetch || fetch)(url)).json()', url)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--bridge', action='store_true')
    parser.add_argument('--chromium')
    args = parser.parse_args()
    with BrowserHarness(bridge=args.bridge, chromium=args.chromium, fixtures=False) as h:
        context, page = h.new_page()
        h.load(page)
        expect(page.locator('.hero')).to_be_visible()
        assert len(get(page, '/api/cars')['cars']) == 8
        page.locator('.nav-actions [data-action="login"]').click()
        expect(page.locator('[data-action="demo-login"]')).to_have_count(0)
        page.locator('.modal [data-action="register"]').click()
        form = page.locator('form[data-form="register"]')
        expect(form).to_be_visible()
        expect(form.locator('[name="accountType"]')).to_have_count(0)
        form.locator('[name="fullName"]').fill('Người dùng kiểm thử')
        form.locator('[name="email"]').fill('customer@example.test')
        form.locator('[name="password"]').fill('Customer@123456')
        form.locator('button[type="submit"]').click()
        assert form.locator('[name="phone"]').evaluate('(el) => el.validity.valueMissing')
        assert get(page, '/api/auth/me')['user'] is None
        form.locator('[name="phone"]').fill('0987654321')
        form.locator('button[type="submit"]').click()
        expect(page.locator('.portal-main')).to_be_visible()
        user = get(page, '/api/auth/me')['user']
        assert user['role'] == 'RENTER' and user['phone'] == '0987654321'
        context.close()
        context, page = h.new_page()
        h.load(page)
        expect(page.locator('.hero')).to_be_visible()
        page.locator('.nav-actions [data-action="login"]').click()
        form = page.locator('form[data-form="login"]')
        form.locator('[name="email"]').fill('admin@drivelux.local')
        form.locator('[name="password"]').fill('Admin@123456')
        form.locator('button[type="submit"]').click()
        expect(page.locator('.portal-main')).to_be_visible()
        assert get(page, '/api/auth/me')['user']['role'] == 'ADMIN'
        context.close()
        assert not h.errors, h.errors
        print('PASS: Clean database, no quick login or account type, required phone, manual registration and admin login')


if __name__ == '__main__':
    main()
