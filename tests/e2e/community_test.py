import argparse
import json
import re
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode
from playwright.sync_api import expect
from browser_harness import BrowserHarness


def api(page, url, data=None):
    return page.evaluate('''async ({url,data}) => {
        const f=window.__previewEnvironment?.fetch||fetch;
        const response=await f(url,data===null?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        return {status:response.status,body:await response.json()};
    }''', {'url':url,'data':data})


def overflow(page):
    assert page.evaluate('document.documentElement.scrollWidth - innerWidth') <= 1


def login(h, page, email):
    h.load(page)
    expect(page.locator('.hero')).to_be_visible()
    button=page.locator('.nav-actions [data-action="login"]')
    if not button.is_visible():
        page.locator('[data-action="mobile-menu"]').click()
        button=page.locator('.mobile-nav [data-action="login"]')
    button.click()
    page.locator('form[data-form="login"] [name="email"]').fill(email)
    page.locator('form[data-form="login"] [name="password"]').fill('Admin@123456')
    page.locator('form[data-form="login"] button[type="submit"]').click()
    expect(page.locator('.portal-main')).to_be_visible()


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--bridge',action='store_true')
    parser.add_argument('--output',default='test-results/community')
    parser.add_argument('--chromium')
    args=parser.parse_args()
    out=Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
    results=[]
    def record(name):
        results.append({'name':name,'passed':True});print('PASS:',name,flush=True)
    with BrowserHarness(bridge=args.bridge,chromium=args.chromium) as h:
        context,page=h.new_page()
        h.load(page)
        expect(page.locator('.nav-links a[href="/owner"]')).to_be_visible()
        expect(page.locator('.nav-links a[href="/about"]')).to_have_text('Về DriveLux')
        expect(page.locator('.nav-links a[href="/#steps"]')).to_have_text('Hướng dẫn thuê xe')
        expect(page.locator('.hero-counter,.hero-photo-caption')).to_have_count(0)
        box=page.locator('.hero').bounding_box();prev=page.locator('[data-hero-prev]').bounding_box();nxt=page.locator('[data-hero-next]').bounding_box()
        assert prev['x']-box['x']<=20 and box['x']+box['width']-nxt['x']-nxt['width']<=20
        page.screenshot(path=str(out/'DriveLux_v1.6_Home.png'))
        record('Guest navbar, renamed guide, no hero counter/caption and arrows at opposite edges')
        page.locator('.nav-links a[href="/owner"]').click()
        expect(page.locator('[data-action="owner-sign-in"]')).to_be_visible()
        page.screenshot(path=str(out/'DriveLux_v1.6_Owner_Guest.png'),full_page=True)
        page.locator('[data-action="owner-sign-in"]').click()
        page.locator('.modal [data-action="register"]').click()
        expect(page.locator('[name="accountType"]')).to_have_count(0)
        expect(page.locator('form[data-form="register"] [name="phone"]')).to_have_attribute('required', '')
        page.keyboard.press('Escape')
        page.locator('[data-action="owner-sign-in"]').click()
        page.locator('form[data-form="login"] [name="email"]').fill('renter@demo.test')
        page.locator('form[data-form="login"] [name="password"]').fill('Admin@123456')
        page.locator('form[data-form="login"] button[type="submit"]').click()
        expect(page.locator('form[data-form="owner-enrollment"]')).to_be_visible()
        assert api(page,'/api/owner/cars')['status']==403
        page.screenshot(path=str(out/'DriveLux_v1.6_Owner_Registration.png'),full_page=True)
        record('Guest owner entry returns after login; public registration has no role selector; unregistered renter denied owner API')
        form=page.locator('form[data-form="owner-enrollment"]')
        form.locator('[name="city"]').select_option('Hà Nội')
        form.locator('[name="phone"]').fill('0987654321')
        form.locator('button[type="submit"]').click()
        expect(form).to_be_visible()
        assert api(page,'/api/auth/me')['body']['user']['role']=='RENTER'
        form.locator('[name="acceptTerms"]').check()
        form.locator('button[type="submit"]').click()
        expect(page.locator('.portal-main')).to_be_visible()
        assert api(page,'/api/auth/me')['body']['user']['role']=='OWNER'
        assert api(page,'/api/owner/cars')['status']==200
        expect(page.locator('.portal-mode-switch')).to_be_visible()
        page.locator('.portal-mode-switch [data-action="switch-role"]').click()
        expect(page.locator('.portal-mode-switch')).to_contain_text('Người thuê')
        assert api(page,'/api/owner/cars')['status']==403
        record('Explicit enrollment requires consent, enables owner APIs, and mode switching restores isolated renter permissions')
        page.locator('.nav-links a[href="/owner"]').click()
        expect(page.locator('[data-action="switch-role"][data-role="OWNER"]')).to_be_visible()
        expect(page.locator('form[data-form="owner-enrollment"]')).to_have_count(0)
        page.locator('[data-action="switch-role"][data-role="OWNER"]').click()
        expect(page.locator('.portal-mode-switch')).to_contain_text('Chủ xe')
        page.locator('.nav-account').click()
        expect(page.locator('form[data-form="profile"]')).to_be_visible()
        record('Already enrolled renter can open owner studio without duplicate registration; profile remains available')
        page.locator('[data-action="logout"]').first.click()
        expect(page.get_by_role('heading',name='Bạn có muốn đăng xuất ?')).to_be_visible()
        assert api(page,'/api/auth/me')['body']['user'] is not None
        page.screenshot(path=str(out/'DriveLux_v1.6_Logout_Confirm.png'))
        page.get_by_role('button',name='Hủy',exact=True).click()
        expect(page.locator('.modal')).to_have_count(0)
        assert api(page,'/api/auth/me')['body']['user'] is not None
        page.locator('[data-action="logout"]').first.click();page.keyboard.press('Escape')
        assert api(page,'/api/auth/me')['body']['user'] is not None
        page.locator('[data-action="logout"]').first.click()
        page.locator('form[data-form="logout"] button[type="submit"]').click()
        expect(page.locator('.hero')).to_be_visible()
        assert api(page,'/api/auth/me')['body']['user'] is None
        login(h,page,'renter@demo.test')
        assert api(page,'/api/auth/me')['body']['user']['role']=='OWNER'
        page.locator('.portal-mode-switch [data-action="switch-role"]').click()
        expect(page.locator('.portal-mode-switch')).to_contain_text('Người thuê')
        assert api(page,'/api/auth/me')['body']['user']['role']=='RENTER'
        record('Logout cancel and Escape preserve session; manual re-login after enrollment and explicit switch to renter mode')
        context.close()

        context,page=h.new_page();login(h,page,'admin@drivelux.local')
        page.locator('.nav-links a[href="/owner"]').click()
        expect(page.get_by_role('heading',name='Khu vực thông tin đối tác')).to_be_visible()
        expect(page.locator('form[data-form="owner-enrollment"]')).to_have_count(0)
        assert api(page,'/api/owner/onboard',{'fullName':'Admin','phone':'0987654321','city':'Hà Nội','acceptTerms':True})['status']==403
        expect(page.locator('.site-header a[href="/owner?tab=new"]')).to_have_count(0)
        page.screenshot(path=str(out/'DriveLux_v1.6_Owner_Admin.png'),full_page=True)
        record('Admin sees owner information and navigation but cannot enroll or publish cars')
        context.close()

        context,page=h.new_page();login(h,page,'renter@demo.test')
        if api(page,'/api/auth/me')['body']['user']['role']=='OWNER':
            page.locator('.portal-mode-switch [data-action="switch-role"]').click()
            expect(page.locator('.portal-mode-switch')).to_contain_text('Người thuê')
        h.load(page,'/airports')
        expect(page.locator('.airport-directory .airport-card')).to_have_count(4)
        catalog=api(page,'/api/airports')['body']['airports']
        assert all(str(a['carCount'])+' xe hỗ trợ' in page.locator(f'.airport-directory a[href="/cars?airport={a["id"]}"]').inner_text() for a in catalog)
        start=(datetime.now()+timedelta(days=12)).strftime('%Y-%m-%dT10:00')
        end=(datetime.now()+timedelta(days=14)).strftime('%Y-%m-%dT10:00')
        page.locator('[name="start"]').fill(start);page.locator('[name="end"]').fill(end)
        page.locator('form[data-form="airport-search"] button[type="submit"]').click()
        expect(page.locator('.airport-directory .airport-card').first).to_contain_text('còn trống')
        page.screenshot(path=str(out/'DriveLux_v1.6_Airports.png'),full_page=True)
        page.locator('.airport-directory a[href*="airport=HAN"]').click()
        expect(page.locator('.listing-main')).to_be_visible()
        expect(page.locator('.airport-list-notice')).to_contain_text('Nội Bài')
        assert page.locator('.car-card').count()==next(a['carCount'] for a in catalog if a['id']=='HAN')
        page.locator('.car-card a[href^="/cars/1?"]').first.click()
        expect(page.locator('form[data-form="book"]')).to_be_visible()
        expect(page.locator('[name="deliveryMethod"]')).to_have_value('AIRPORT')
        expect(page.locator('#detail-start')).to_have_value(start)
        expect(page.locator('#detail-end')).to_have_value(end)
        expect(page.locator('[name="airportId"]')).to_have_value('HAN')
        expect(page.locator('#quote-result')).to_contain_text('Giao nhận tại sân bay')
        record('Airport catalog uses database counts; selected airport and dates persist through listing to booking')
        page.locator('[name="airportTerminal"]').select_option('T2')
        page.locator('[name="flightNumber"]').fill('VN123')
        page.locator('[name="arrivalAt"]').fill(start[:11]+'11:00')
        page.locator('[name="arrivalAt"]').blur()
        expect(page.locator('#quote-result .error-note')).to_be_visible()
        expect(page.locator('#booking-submit')).to_be_disabled()
        page.locator('[name="arrivalAt"]').fill(start[:11]+'09:00')
        page.locator('[name="arrivalAt"]').blur()
        expect(page.locator('#booking-submit')).to_be_enabled()
        page.screenshot(path=str(out/'DriveLux_v1.6_Airport_Booking.png'),full_page=True)
        page.locator('#booking-submit').click()
        expect(page.locator('.booking-detail-hero')).to_be_visible()
        expect(page.locator('.airport-booking-summary')).to_contain_text('Nội Bài · T2')
        expect(page.locator('.airport-booking-summary')).to_contain_text('VN123')
        booking_id=h.current_path(page).split('/')[-1]
        booking=api(page,f'/api/bookings/{booking_id}')['body']['booking']
        assert booking['delivery_fee']==300000 and booking['airport_id']=='HAN' and booking['airport_terminal']=='T2'
        page.screenshot(path=str(out/'DriveLux_v1.6_Airport_Order.png'),full_page=True)
        record('Invalid flight timing disables booking; valid terminal, flight and server fee persist in order')
        page.locator('[data-action="cancel-booking"]').click()
        page.locator('form[data-form="cancel-booking"] [name="reason"]').fill('Đổi thời gian chuyến bay')
        page.locator('form[data-form="cancel-booking"] button[type="submit"]').click()
        page.get_by_role('link',name=re.compile('Đặt lại xe')).first.click()
        expect(page.locator('[name="deliveryMethod"]')).to_have_value('AIRPORT')
        expect(page.locator('[name="airportTerminal"]')).to_have_value('T2')
        expect(page.locator('#booking-submit')).to_be_enabled()
        page.locator('#booking-submit').click()
        expect(page.locator('.booking-detail-hero')).to_be_visible()
        new_id=h.current_path(page).split('/')[-1]
        assert new_id!=booking_id
        assert api(page,f'/api/bookings/{booking_id}')['body']['booking']['status']=='CANCELLED'
        record('Cancel and rebook airport order creates new ID and keeps original canceled record')
        context.close()

        context,page=h.new_page();login(h,page,'owner@demo.test')
        h.load(page,'/owner?tab=cars')
        expect(page.locator('[data-action="airport-settings"][data-id="1"]')).to_be_visible()
        page.locator('[data-action="airport-settings"][data-id="1"]').click()
        expect(page.locator('form[data-form="airport-settings"]')).to_be_visible()
        page.locator('[name="fee-HAN"]').fill('325000')
        page.screenshot(path=str(out/'DriveLux_v1.6_Owner_Airport_Settings.png'))
        page.locator('form[data-form="airport-settings"] button[type="submit"]').click()
        expect(page.locator('.modal')).to_have_count(0)
        assert api(page,'/api/cars/1')['body']['car']['airports'][0]['fee']==325000
        h.load(page,f'/bookings/{new_id}')
        expect(page.locator('.airport-booking-summary')).to_contain_text('VN123')
        assert api(page,f'/api/bookings/{new_id}')['body']['booking']['delivery_fee']==300000
        record('Owner configures airport fee; owner sees flight details and old order keeps original quoted fee')
        context.close()

        for width,height in [(1440,1000),(1024,900),(390,844),(320,720)]:
            context,page=h.new_page(width,height)
            h.load(page,'/about')
            expect(page.locator('.about-page')).to_be_visible()
            expect(page.locator('h1')).to_contain_text('Chọn chiếc xe.')
            assert 'MIOTO' not in page.locator('main').inner_text()
            overflow(page)
            if width in [1440,390]:page.screenshot(path=str(out/f'DriveLux_v1.6_About_{width}.png'),full_page=True)
            h.load(page,'/airports');expect(page.locator('.airport-card')).to_have_count(4);overflow(page)
            if width==390:page.screenshot(path=str(out/'DriveLux_v1.6_Airports_Mobile.png'),full_page=True)
            h.load(page,'/owner');expect(page.locator('.owner-landing')).to_be_visible();overflow(page)
            if width<1180:
                page.locator('[data-action="mobile-menu"]').click()
                expect(page.locator('.mobile-nav a[href="/owner"]')).to_be_visible()
                expect(page.locator('.mobile-nav a[href="/about"]')).to_be_visible()
                expect(page.locator('.mobile-nav a[href="/#steps"]')).to_have_text('Hướng dẫn thuê xe')
            record(f'About, airports, owner landing and navbar fit {width}px without horizontal overflow')
            context.close()
        context,page=h.new_page(390,844);login(h,page,'owner@demo.test')
        expect(page.locator('.portal-mode-switch [data-action="switch-role"]')).to_be_visible()
        page.locator('.portal-mode-switch [data-action="switch-role"]').click()
        expect(page.locator('.portal-mode-switch')).to_contain_text('Người thuê')
        page.locator('[data-action="mobile-menu"]').click()
        page.locator('.mobile-nav [data-action="logout"]').click()
        expect(page.get_by_role('heading',name='Bạn có muốn đăng xuất ?')).to_be_visible();overflow(page)
        page.screenshot(path=str(out/'DriveLux_v1.6_Logout_Mobile.png'))
        page.get_by_role('button',name='Hủy',exact=True).click()
        assert api(page,'/api/auth/me')['body']['user']['role']=='RENTER'
        record('Mobile owner mode switch and safe logout confirmation work')
        context.close()
        assert not h.errors,h.errors
        record('No uncaught JavaScript errors in new workflows')
        report={'version':'1.6.0','browser':'Chromium','mode':'local API bridge' if args.bridge else 'direct HTTP','results':results,'errors':h.errors}
        (out/'community-results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    print(f'{len(results)}/{len(results)} groups passed',flush=True)


if __name__=='__main__':
    main()
