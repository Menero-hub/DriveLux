import test from 'node:test';
import assert from 'node:assert/strict';
import {createRateProvider,convertBooking,validRatePayload,supportedCurrencies} from '../../backend/modules/currency/provider.mjs';
import {paymentCatalogs} from '../../frontend/js/i18n/payment-catalog.js';
const now=Date.parse('2026-11-16T10:00:00Z');
const booking={base_price:1000000,service_fee:50000,insurance_fee:100000,delivery_fee:200000,deposit:3000000,total_amount:4350000};
const fixture=(age=3600000)=>({result:'success',base_code:'VND',time_last_update_unix:(now-age)/1000,time_next_update_unix:(now-age+86400000)/1000,rates:Object.fromEntries(supportedCurrencies.map(code=>[code,code==='VND'?1:code==='JPY'?0.006:code==='KRW'?0.05:0.00004]))});
test('Currency provider validates codes, timestamps, base and strictly positive rates',()=>{
 assert.equal(validRatePayload(fixture(),now),true);
 for(const data of [{...fixture(),base_code:'USD'},{...fixture(),time_last_update_unix:(now+86400000)/1000},{...fixture(),rates:{...fixture().rates,USD:0}},{...fixture(),rates:{...fixture().rates,VND:2}}])assert.equal(validRatePayload(data,now),false);
});
test('Only one rate request is made concurrently and cached data is reused',async()=>{
 let calls=0,saves=0;
 const provider=createRateProvider({clock:()=>now,fetcher:async()=>{calls++;await new Promise(r=>setTimeout(r,5));return {ok:true,json:async()=>fixture()};},save:()=>saves++});
 const results=await Promise.all(Array.from({length:8},()=>provider.rates()));assert.equal(calls,1);assert.equal(saves,1);assert.ok(results.every(r=>!r.stale));
 await provider.rates();assert.equal(calls,1);
});
test('Stale cached rates are labelled and unavailable/invalid rates never invent a price',async()=>{
 let calls=0;
 const stale=createRateProvider({load:()=>fixture(2*86400000),clock:()=>now,fetcher:async()=>{calls++;throw Error('Offline');}});
 assert.equal((await stale.rates()).stale,true);assert.equal((await stale.rates()).stale,true);assert.equal(calls,1);
 const none=createRateProvider({load:()=>fixture(8*86400000),clock:()=>now,fetcher:async()=>{throw Error('Offline');}});
 assert.equal((await convertBooking(booking,'USD',none)).available,false);
 const invalid=createRateProvider({clock:()=>now,fetcher:async()=>({ok:true,json:async()=>({...fixture(),rates:{VND:1}})})});assert.equal(await invalid.rates(),null);
});
test('Conversions are display-only, include the deposit, round correctly and do not expose a full rates feed',async()=>{
 const provider=createRateProvider({clock:()=>now,load:()=>fixture(),fetcher:async()=>{throw Error('Unexpected fetch');}});
 const before=structuredClone(booking);const usd=await convertBooking(booking,'USD',provider);
 assert.equal(usd.amounts.total,174);assert.equal(usd.amounts.deposit,120);assert.equal(usd.currency,'USD');assert.equal(usd.settlementCurrency,'VND');assert.equal(usd.rates,undefined);assert.equal(usd.source,'ExchangeRate-API');assert.deepEqual(booking,before);
 const jpy=await convertBooking(booking,'JPY',provider);assert.equal(jpy.amounts.total,26100);
 const vnd=await convertBooking(booking,'VND',{rates:()=>{throw Error('No network for VND');}});assert.equal(vnd.amounts.total,4350000);
 await assert.rejects(()=>convertBooking(booking,'XXX',provider),RangeError);
});
test('Every new checkout label has translations in all six supported languages',()=>{
 const keys=Object.keys(paymentCatalogs.vi).sort();assert.ok(keys.length>=60);
 for(const [lang,catalog]of Object.entries(paymentCatalogs)){assert.deepEqual(Object.keys(catalog).sort(),keys);for(const key of keys)assert.ok(catalog[key],lang+key);}
 assert.equal(paymentCatalogs.en['Khi nhận xe'],'At pickup');assert.equal(paymentCatalogs.ja['Tiền mặt'],'現金');
});
