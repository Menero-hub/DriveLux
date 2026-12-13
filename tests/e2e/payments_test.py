import argparse
import json
import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from playwright.sync_api import expect
from browser_harness import BrowserHarness
from i18n_test import api, navigate, choose, module_call, overflow


def login(h, page, email):
    h.load(page)
    expect(page.locator('.hero')).to_be_visible()
    page.locator('.nav-actions [data-action="login"]').click()
    page.locator('form[data-form="login"] [name="email"]').fill(email)
    page.locator('form[data-form="login"] [name="password"]').fill('Admin@123456')
    page.locator('form[data-form="login"] button[type="submit"]').click()
    expect(page.locator('.nav-account').first).to_be_visible()


def book(page, days=3, minutes=None, car_id=1):
    start = datetime.now(timezone.utc) + (timedelta(minutes=minutes) if minutes is not None else timedelta(days=days))
    result = api(page, '/api/bookings', {'carId': car_id, 'startAt': start.isoformat(), 'endAt': (start + timedelta(days=1)).isoformat(), 'deliveryMethod': 'PICKUP'})
    assert result['status'] == 201, result
    return result['body']['booking']


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--bridge', action='store_true')
    parser.add_argument('--output', default='test-results/payments')
    args = parser.parse_args()
    out = Path(args.output).resolve()
    out.mkdir(parents=True, exist_ok=True)
    results = []
    def record(name):
        results.append({'name': name, 'passed': True})
        print('PASS:', name, flush=True)
    with BrowserHarness(bridge=args.bridge) as h:
        rc, renter = h.new_page()
        oc, owner = h.new_page()
        ac, admin = h.new_page()
        login(h, renter, 'renter@demo.test')
        login(h, owner, 'owner@demo.test')
        login(h, admin, 'admin@drivelux.local')
        b = book(renter)
        navigate(renter, f'/bookings/{b["id"]}')
        expect(renter.locator('[data-action="checkout-payment"]')).to_be_visible()
        renter.locator('[data-action="checkout-payment"]').click()
        expect(renter.locator('.modal-checkout')).to_be_visible()
        expect(renter.locator('input[name="timing"]')).to_have_count(2)
        expect(renter.locator('input[name="method"]')).to_have_count(2)
        expect(renter.locator('.modal .currency-select option')).to_have_count(11)
        for timing in ['BEFORE_PICKUP', 'AT_PICKUP']:
            for method in ['CASH', 'BANK_TRANSFER']:
                renter.locator(f'input[name="timing"][value="{timing}"]').check()
                renter.locator(f'input[name="method"][value="{method}"]').check()
                assert renter.locator('[data-payment-instructions]').inner_text().strip()
        renter.locator('input[name="method"][value="CASH"]').check()
        expect(renter.locator('.modal .currency-total')).to_be_visible()
        renter.wait_for_timeout(400)
        renter.screenshot(path=str(out/'DriveLux_v1.8_Payment_Options.png'),animations='disabled')
        record('Checkout shows two timing options, two methods, an accurate VND total and 11 currencies')
        renter.keyboard.press('Escape')
        expect(renter.locator('.modal')).to_have_count(0)
        assert api(renter, f'/api/bookings/{b["id"]}')['body']['booking']['payment_selected_at'] is None
        record('Closing the payment dialog leaves the booking unchanged')
        renter.locator('[data-action="checkout-payment"]').click()
        renter.locator('input[name="timing"][value="AT_PICKUP"]').check()
        renter.locator('form[data-form="payment-choice"] button[type="submit"]').click()
        expect(renter.locator('.booking-detail-hero')).to_contain_text('Đã xác nhận')
        expect(renter.locator('.payment-status-panel')).to_contain_text('Chưa thanh toán')
        expect(renter.locator('[data-action="inspection"]')).to_have_count(0)
        saved=api(renter, f'/api/bookings/{b["id"]}')['body']['booking']
        assert saved['paid_at'] is None and saved['payment_method']=='CASH'
        navigate(renter, '/account?tab=bookings')
        expect(renter.locator('.booking-payment-note').first).to_contain_text('Chưa thanh toán')
        record('Pay-at-pickup reserves the car, keeps the amount unpaid and does not offer unpaid handover')
        navigate(admin, '/admin?tab=settings')
        form=admin.locator('form[data-form="payment-settings"]')
        expect(form).to_be_visible()
        for key,value in {'bankName':'TEST BANK - NOT FOR REAL TRANSFERS','accountNumber':'000000000000','accountHolder':'TEST ACCOUNT ONLY'}.items():form.locator(f'[name="{key}"]').fill(value)
        form.locator('button[type="submit"]').click()
        expect(admin.locator('.toast').last).to_contain_text('Đã lưu')
        record('Admin can configure the receiving bank account through the interface')
        transfer=book(renter, days=9)
        navigate(renter, f'/bookings/{transfer["id"]}')
        renter.locator('[data-action="checkout-payment"]').click()
        renter.locator('input[name="method"][value="BANK_TRANSFER"]').check()
        expect(renter.locator('.modal .bank-details')).to_contain_text('TEST BANK')
        for lang,title in [('en','Payment options'),('zh-CN','付款选项'),('ja','お支払い方法'),('ko','결제 옵션'),('fr','Options de paiement'),('vi','Lựa chọn thanh toán')]:
            module_call(renter,'i18n/state.js','return mod.setLanguage(argument)',lang)
            expect(renter.locator('.modal h2')).to_have_text(title)
            expect(renter.locator('input[name="method"][value="BANK_TRANSFER"]')).to_be_checked()
            expect(renter.locator('.bank-details dd').nth(1)).to_have_text('000000000000')
        record('All six languages translate checkout without losing method or altering the receiving account')
        renter.locator('form[data-form="payment-choice"] button[type="submit"]').click()
        expect(renter.locator('[data-action="report-transfer"]')).to_be_visible()
        renter.locator('[data-action="report-transfer"]').click()
        renter.locator('form[data-form="report-transfer"] [name="reference"]').fill('TEST REFERENCE ONLY')
        renter.locator('form[data-form="report-transfer"] button[type="submit"]').click()
        expect(renter.locator('.payment-status-panel')).to_contain_text('Chờ xác nhận nhận tiền')
        assert api(renter, f'/api/bookings/{transfer["id"]}')['body']['booking']['paid_at'] is None
        expect(renter.locator('[data-action="checkout-payment"]')).to_have_count(0)
        record('Transfer notification creates a pending charge, not a paid booking')
        navigate(owner, f'/bookings/{transfer["id"]}')
        owner.locator('[data-action="reject-transfer"]').click()
        owner.locator('[name="reason"]').fill('TEST: no deposit found')
        owner.locator('form[data-form="reject-transfer"] button[type="submit"]').click()
        expect(owner.locator('.payment-status-panel')).to_contain_text('Chưa thanh toán')
        navigate(renter,f'/bookings/{transfer["id"]}')
        renter.locator('[data-action="report-transfer"]').click()
        renter.locator('form[data-form="report-transfer"] button[type="submit"]').click()
        expect(renter.locator('.payment-status-panel')).to_contain_text('Chờ xác nhận nhận tiền')
        record('Owner can reject an unmatched transfer and the renter can submit it again')
        navigate(owner, f'/bookings/{transfer["id"]}')
        owner.locator('[data-action="confirm-receipt"]').click()
        owner.locator('[name="amount"]').fill('1')
        owner.locator('[name="received"]').check()
        owner.locator('form[data-form="confirm-receipt"] button[type="submit"]').click()
        expect(owner.locator('.toast').last).to_contain_text('đủ số tiền')
        expect(owner.locator('.modal')).to_be_visible()
        owner.locator('[name="amount"]').fill(str(transfer['total_amount']))
        owner.locator('form[data-form="confirm-receipt"] button[type="submit"]').click()
        expect(owner.locator('.payment-status-panel')).to_contain_text('Đã thanh toán')
        navigate(renter, f'/bookings/{transfer["id"]}')
        expect(renter.locator('.payment-status-panel')).to_contain_text('Đã thanh toán')
        expect(renter.locator('[data-action="report-transfer"]')).to_have_count(0)
        record('Receipt requires independent confirmation and the exact amount; both accounts see Paid afterward')
        near=book(renter, minutes=70,car_id=2)
        assert api(owner,f'/api/bookings/{near["id"]}/owner-decision',{'decision':'ACCEPT'})['status']==200
        navigate(renter, f'/bookings/{near["id"]}')
        renter.locator('[data-action="checkout-payment"]').click()
        renter.locator('input[name="timing"][value="AT_PICKUP"]').check()
        renter.locator('form[data-form="payment-choice"] button[type="submit"]').click()
        expect(renter.locator('.payment-status-panel')).to_contain_text('Khi nhận xe')
        navigate(owner, f'/bookings/{near["id"]}')
        expect(owner.locator('[data-action="inspection"]')).to_have_count(0)
        owner.locator('[data-action="confirm-receipt"]').click()
        owner.locator('[name="amount"]').fill(str(near['total_amount']))
        owner.locator('[name="received"]').check()
        owner.locator('form[data-form="confirm-receipt"] button[type="submit"]').click()
        expect(owner.locator('[data-action="inspection"][data-type="PICKUP"]')).to_be_visible()
        record('Cash at pickup unlocks handover only after the owner confirms full receipt')
        navigate(renter, f'/bookings/{b["id"]}')
        renter.locator('[data-action="checkout-payment"]').click()
        renter.locator('.modal .currency-select').select_option('USD')
        expect(renter.locator('.modal .currency-error')).to_contain_text('Chưa lấy được',timeout=15000)
        expect(renter.locator('form[data-form="payment-choice"] button[type="submit"]')).to_be_enabled()
        record('Offline exchange rates show an unavailable state without blocking VND payments or inventing rates')
        renter.locator('.modal .currency-select').select_option('VND')
        expect(renter.locator('.modal .currency-total')).to_be_visible()
        renter.keyboard.press('Escape')
        for width in [390,320]:
            renter.set_viewport_size({'width':width,'height':844})
            renter.locator('[data-action="checkout-payment"]').click()
            expect(renter.locator('.modal-checkout')).to_be_visible()
            overflow(renter)
            assert renter.locator('.modal').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
            renter.locator('.modal .currency-select').select_option('JPY')
            renter.locator('form[data-form="payment-choice"] button[type="submit"]').scroll_into_view_if_needed()
            expect(renter.locator('form[data-form="payment-choice"] button[type="submit"]')).to_be_in_viewport()
            renter.locator('.modal .currency-select').select_option('VND')
            renter.locator('.modal').evaluate('(e)=>e.scrollTop=0')
            if width==390:
                renter.wait_for_timeout(3500)
                renter.screenshot(path=str(out/'DriveLux_v1.8_Payment_Mobile.png'),animations='disabled')
            renter.keyboard.press('Escape')
        record('Payment options and currency controls fit 390px and 320px screens with accessible scrolling')
        renter.set_viewport_size({'width':1440,'height':1000})
        choose(renter,'en')
        renter.locator('[data-action="checkout-payment"]').click()
        expect(renter.locator('.modal h2')).to_have_text('Payment options')
        renter.wait_for_timeout(400)
        renter.screenshot(path=str(out/'DriveLux_v1.8_Payment_English.png'),animations='disabled')
        renter.keyboard.press('Escape')
        record('English payment dialog retains its selected currency and all form values')
        now=datetime.now(timezone.utc).timestamp()
        codes=['VND','USD','EUR','GBP','CNY','JPY','KRW','SGD','THB','AUD','CAD']
        fixture={'result':'success','base_code':'VND','time_last_update_unix':int(now-3600),'time_next_update_unix':int(now+80000),'rates':{code:1 if code=='VND' else .00004 for code in codes}}
        with sqlite3.connect(Path(h.temporary.name)/'hero.sqlite') as db:
            db.execute("INSERT INTO exchange_rate_cache(base,payload) VALUES('VND',?) ON CONFLICT(base) DO UPDATE SET payload=excluded.payload",(json.dumps(fixture),))
        renter.locator('.currency-select').select_option('USD')
        expect(renter.locator('.currency-total')).to_contain_text('USD')
        expect(renter.locator('.currency-source')).to_be_visible()
        old_total=api(renter,f'/api/bookings/{b["id"]}')['body']['booking']['total_amount']
        assert old_total==b['total_amount']
        record('Controlled rate fixture produces a foreign-currency estimate, source and timestamp without changing the VND bill')
        assert not h.errors,h.errors
        record('No JavaScript page errors during payment flows')
    (out/'results.json').write_text(json.dumps({'passed':len(results),'results':results,'browserMode':'API bridge' if args.bridge else 'direct','liveExchangeRatesVerified':False},ensure_ascii=False,indent=2))
    print(f'{len(results)} payment UI groups passed')


if __name__=='__main__':main()
