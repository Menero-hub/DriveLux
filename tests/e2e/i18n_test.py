import argparse
import json
import re
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qs, urlencode
from playwright.sync_api import expect
from browser_harness import BrowserHarness


def module_call(page, path, expression, argument=None):
    return page.evaluate('''async ({path,expression,argument}) => {
        const mod=await import(window.__previewEnvironment ? 'drivelux/'+path : '/js/'+path);
        return await new Function('mod','argument',expression)(mod,argument);
    }''', {'path':path,'expression':expression,'argument':argument})


def navigate(page, path):
    module_call(page,'core/navigation.js','return mod.navigate(argument)',path)


def api(page, path, data=None):
    return page.evaluate('''async ({path,data})=>{
        const request=window.__previewEnvironment?.fetch||fetch;
        const result=await request(path,data===null?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
        return {status:result.status,body:await result.json()};
    }''',{'path':path,'data':data})


def choose(page, language):
    toggle=page.locator('[data-language-toggle]')
    toggle.scroll_into_view_if_needed()
    if toggle.get_attribute('aria-expanded')!='true':toggle.click()
    page.locator(f'[data-language="{language}"]').click()
    expect(page.locator('html')).to_have_attribute('lang',language)
    expect(page.locator('#language-panel')).to_be_hidden()


def overflow(page):
    assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--bridge',action='store_true')
    parser.add_argument('--output',default='test-results/i18n')
    parser.add_argument('--chromium')
    args=parser.parse_args()
    out=Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
    results=[]
    def record(name):
        results.append({'name':name,'passed':True});print('PASS:',name,flush=True)
    with BrowserHarness(bridge=args.bridge,chromium=args.chromium) as h:
        context,page=h.new_page(reduced_motion='reduce')
        h.load(page);expect(page.locator('.hero')).to_be_visible()
        expect(page.locator('html')).to_have_attribute('lang','vi')
        toggle=page.locator('[data-language-toggle]')
        expect(toggle).to_be_visible()
        box=toggle.bounding_box();header=page.locator('.nav-inner').bounding_box()
        assert box['x']>header['x']+header['width']*.75
        toggle.click();expect(page.locator('.language-option')).to_have_count(6)
        assert page.locator('.language-option img').evaluate_all('(images)=>images.every(i=>i.complete&&i.naturalWidth>0)')
        assert page.locator('[data-language="vi"]').get_attribute('aria-pressed')=='true'
        page.screenshot(path=str(out/'DriveLux_v1.7_Language_Menu.png'))
        page.keyboard.press('ArrowDown');expect(page.locator('[data-language="vi"]')).to_be_focused()
        page.keyboard.press('End');expect(page.locator('[data-language="fr"]')).to_be_focused()
        page.keyboard.press('Home');expect(page.locator('[data-language="vi"]')).to_be_focused()
        page.keyboard.press('Escape');expect(toggle).to_be_focused();expect(page.locator('#language-panel')).to_be_hidden()
        toggle.click();page.locator('h1').click();expect(page.locator('#language-panel')).to_be_hidden()
        record('Top-right selector, six local flags, selection state, arrow keys, Escape and outside click')
        page.locator('.hero').evaluate('(element)=>element.dataset.preservationTest="same-node"')
        for language,home in [('en','Home'),('zh-CN','首页'),('ja','ホーム'),('ko','홈'),('fr','Accueil'),('vi','Trang chủ')]:
            choose(page,language)
            expect(page.locator('.nav-links a[href="/"]')).to_have_text(home)
            assert page.locator('.hero').get_attribute('data-preservation-test')=='same-node'
            assert h.current_path(page)=='/'
            overflow(page)
        record('All six languages translate navbar and keep the same hero DOM and current route')
        choose(page,'en')
        expect(page.locator('h1')).not_to_contain_text('hành trình')
        expect(page.locator('.topnote')).to_contain_text('Vietnam')
        page.screenshot(path=str(out/'DriveLux_v1.7_Home_English.png'))
        navigate(page,'/cars');expect(page.locator('form[data-form="filters"]')).to_be_visible()
        expect(page.locator('.filter-panel')).to_contain_text('Transmission')
        select=page.locator('select[name="transmission"]')
        assert select.locator('option').all_text_contents()==['All','Automatic','Manual']
        assert select.locator('option').evaluate_all('(options)=>options.map(o=>o.value)')==['','Tự động','Số sàn']
        page.locator('input[name="q"]').fill('Toyota')
        select.select_option('Tự động')
        choose(page,'fr')
        expect(page.locator('input[name="q"]')).to_have_value('Toyota')
        expect(select).to_have_value('Tự động')
        choose(page,'en')
        page.locator('form[data-form="filters"] button[type="submit"]').click()
        expect(page.locator('.car-card')).to_have_count(1)
        assert 'T%E1%BB%B1' in page.evaluate('window.__previewEnvironment?.location.search || location.search')
        expect(page.locator('.car-card')).to_contain_text('Toyota')
        record('Translated select labels preserve Vietnamese API values and draft inputs; filtered results are correct')
        page.screenshot(path=str(out/'DriveLux_v1.7_Cars_English.png'),full_page=True)
        for path,selector in [('/airports','.airport-directory'),('/about','.about-page'),('/owner','.owner-landing'),('/cars/1','form[data-form="book"]')]:
            navigate(page,path);expect(page.locator(selector)).to_be_visible()
            assert page.locator('html').get_attribute('lang')=='en'
            assert not re.search(r'\b(Chọn ngôn ngữ|Đăng nhập|Trang chủ)\b',page.locator('.site-header').inner_text())
            overflow(page)
        record('Newly rendered airport, about, owner and car-detail pages inherit selected language')
        page.locator('.nav-actions [data-action="login"]').click()
        expect(page.locator('.modal')).to_be_visible()
        expect(page.locator('.modal')).to_contain_text('Log in')
        page.locator('form[data-form="login"] [name="email"]').fill('renter@demo.test')
        page.locator('form[data-form="login"] [name="password"]').fill('Admin@123456')
        page.locator('form[data-form="login"] button[type="submit"]').click()
        expect(page.locator('.nav-account')).to_be_visible()
        page.locator('.nav-account').click();expect(page.locator('form[data-form="profile"]')).to_be_visible()
        profile=page.locator('form[data-form="profile"]')
        name=profile.locator('[name="fullName"]');phone=profile.locator('[name="phone"]')
        name.fill('Guest Jane Nguyen');phone.fill('0987771234')
        choose(page,'ja')
        expect(name).to_have_value('Guest Jane Nguyen');expect(phone).to_have_value('0987771234')
        choose(page,'en')
        assert api(page,'/api/auth/me')['body']['user']['role']=='RENTER'
        profile.locator('button[type="submit"]').click()
        expect(page.locator('.nav-account-name')).to_have_text('Guest Jane Nguyen')
        assert api(page,'/api/auth/me')['body']['user']['phone']=='0987771234'
        page.screenshot(path=str(out/'DriveLux_v1.7_Profile_English.png'),full_page=True)
        record('English manual login, all-language profile form preservation and actual profile update')
        start=(datetime.now()+timedelta(days=21)).strftime('%Y-%m-%dT10:00')
        end=(datetime.now()+timedelta(days=23)).strftime('%Y-%m-%dT10:00')
        navigate(page,'/cars/1?'+urlencode({'airport':'HAN','start':start+':00+07:00','end':end+':00+07:00'}))
        expect(page.locator('#booking-submit')).to_be_enabled()
        page.locator('[name="airportTerminal"]').select_option('T2')
        page.locator('[name="flightNumber"]').fill('VN123')
        page.locator('[name="arrivalAt"]').fill(start[:11]+'09:00');page.locator('[name="arrivalAt"]').blur()
        choose(page,'ko')
        expect(page.locator('[name="flightNumber"]')).to_have_value('VN123')
        expect(page.locator('[name="airportTerminal"]')).to_have_value('T2')
        expect(page.locator('#detail-start')).to_have_value(start)
        choose(page,'en')
        expect(page.locator('#quote-result')).to_contain_text('VND')
        page.locator('#booking-submit').click();expect(page.locator('.booking-detail-hero')).to_be_visible()
        booking_id=h.current_path(page).split('/')[-1]
        booking=api(page,f'/api/bookings/{booking_id}')['body']['booking']
        assert booking['airport_id']=='HAN' and booking['flight_number']=='VN123'
        assert booking['delivery_fee']==300000 and booking['renter_id']
        expect(page.locator('.airport-booking-summary')).to_contain_text('VN123')
        assert page.locator('time[data-localized-time]').count()>0
        text_en=page.locator('time[data-localized-time]').first.inner_text()
        iso=page.locator('time[data-localized-time]').first.get_attribute('datetime')
        choose(page,'fr')
        assert page.locator('time[data-localized-time]').first.get_attribute('datetime')==iso
        assert page.locator('time[data-localized-time]').first.inner_text()!=text_en
        choose(page,'en')
        page.screenshot(path=str(out/'DriveLux_v1.7_Airport_Booking_English.png'),full_page=True)
        page.locator('[data-action="cancel-booking"]').click()
        reason=page.locator('form[data-form="cancel-booking"] [name="reason"]')
        assert not re.search('[ảầề]',reason.get_attribute('placeholder') or '')
        reason.fill('Changed flight schedule')
        page.locator('form[data-form="cancel-booking"] button[type="submit"]').click()
        expect(page.locator('.booking-detail-hero')).to_be_visible()
        page.locator('a[href*="rebook="]').first.click()
        expect(page.locator('#booking-submit')).to_be_enabled()
        page.locator('#booking-submit').click();expect(page.locator('.booking-detail-hero')).to_be_visible()
        assert h.current_path(page).split('/')[-1]!=booking_id
        assert api(page,f'/api/bookings/{booking_id}')['body']['booking']['status']=='CANCELLED'
        record('Airport booking, date localisation, VND display, cancellation and rebooking retain exact backend data')
        navigate(page,'/account?tab=profile');expect(page.locator('form[data-form="profile"]')).to_be_visible()
        page.locator('[data-action="logout"]').first.click()
        expect(page.locator('.modal')).to_contain_text('log out')
        page.keyboard.press('Escape')
        assert api(page,'/api/auth/me')['body']['user'] is not None
        page.locator('[data-action="logout"]').first.click()
        page.locator('form[data-form="logout"] button[type="submit"]').click()
        expect(page.locator('.hero')).to_be_visible()
        assert api(page,'/api/auth/me')['body']['user'] is None
        expect(page.locator('html')).to_have_attribute('lang','en')
        record('Translated logout confirmation keeps session on cancel and language after actual logout')
        context.close()

        for email,role in [('owner@demo.test','OWNER'),('admin@drivelux.local','ADMIN')]:
            context,page=h.new_page(reduced_motion='reduce');h.load(page)
            expect(page.locator('.hero')).to_be_visible();choose(page,'fr')
            page.locator('.nav-actions [data-action="login"]').click()
            page.locator('form[data-form="login"] [name="email"]').fill(email)
            page.locator('form[data-form="login"] [name="password"]').fill('Admin@123456')
            page.locator('form[data-form="login"] button[type="submit"]').click()
            expect(page.locator('.portal-main')).to_be_visible()
            choose(page,'en')
            assert api(page,'/api/auth/me')['body']['user']['role']==role
            page.locator('.nav-account').click();expect(page.locator('form[data-form="profile"]')).to_be_visible()
            overflow(page)
            assert api(page,'/api/bookings',{'carId':1})['status']==403
            record(f'{role} manual login and profile work; language selection does not grant renter permissions')
            context.close()

        for width,height in [(1440,1000),(1024,900),(390,844),(320,720)]:
            context,page=h.new_page(width,height,reduced_motion='reduce');h.load(page)
            expect(page.locator('.hero')).to_be_visible()
            for language in ['en','zh-CN','ja','ko','fr']:
                choose(page,language);overflow(page)
                if width<620:
                    page.locator('[data-action="mobile-menu"]').click()
                    expect(page.locator('.mobile-nav a[href="/about"]')).to_be_visible()
                    page.locator('[data-action="mobile-menu"]').click()
            choose(page,'en')
            for path,selector in [('/cars','.car-grid'),('/airports','.airport-directory'),('/about','.about-page')]:
                navigate(page,path);expect(page.locator(selector)).to_be_visible();overflow(page)
            if width==390:
                navigate(page,'/');expect(page.locator('.hero')).to_be_visible()
                page.locator('[data-language-toggle]').click()
                page.screenshot(path=str(out/'DriveLux_v1.7_Mobile_Languages.png'))
            record(f'Six-language navigation, translated pages and menu fit {width}px without horizontal overflow')
            context.close()
        assert not h.errors,h.errors
        record('No uncaught browser JavaScript errors')
    (out/'results.json').write_text(json.dumps({'passed':len(results),'failed':0,'bridge':args.bridge,'results':results},ensure_ascii=False,indent=2))
    print(f'{len(results)}/{len(results)} passed')

if __name__=='__main__':main()
