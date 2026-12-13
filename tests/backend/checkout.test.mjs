import { prepareFixture } from '../fixtures/database.mjs';
import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {migrateCheckout} from '../../backend/database/migrations/06-checkout.mjs';
const directory=mkdtempSync(join(tmpdir(),'drivelux-checkout-'));
const file=join(directory,'test.sqlite');
let base,server,renter,owner,admin,other,nextDay=1;
async function request(path,{cookie,method='GET',data}={}) {
 const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined});
 return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
const post=(path,data,cookie)=>request(path,{method:'POST',data,cookie});
async function login(email){const r=await post('/api/auth/login',{email,password:'Admin@123456'});assert.equal(r.status,200);return r.cookie;}
async function createBooking({soon=false,carId=1}={}) {
 const startAt=new Date(Date.now()+(soon?60*60000:nextDay++*3*86400000)).toISOString();
 const r=await post('/api/bookings',{carId,startAt,endAt:new Date(Date.parse(startAt)+24*3600000).toISOString(),deliveryMethod:'PICKUP'},renter);
 assert.equal(r.status,201,JSON.stringify(r.body));
 if(r.body.booking.status==='PENDING_OWNER')await post(`/api/bookings/${r.body.booking.id}/owner-decision`,{decision:'ACCEPT'},owner);
 return (await request(`/api/bookings/${r.body.booking.id}`,{cookie:renter})).body.booking;
}
const choose=(b,timing,method,cookie=renter)=>post(`/api/bookings/${b.id}/payment-choice`,{timing,method},cookie);
const confirm=(b,cookie=owner,extra={})=>post(`/api/bookings/${b.id}/confirm-receipt`,{received:true,amount:b.total_amount,...extra},cookie);
const inspect=(b,cookie)=>post(`/api/bookings/${b.id}/inspection`,{type:'PICKUP',mileage:100,fuel:100,licenseChecked:true},cookie);
before(async()=>{
 const port=await new Promise(resolvePort=>{const probe=createServer();probe.listen(0,'127.0.0.1',()=>{const p=probe.address().port;probe.close(()=>resolvePort(p));});});
 base=`http://127.0.0.1:${port}`;
 prepareFixture(file);
 server=spawn(process.execPath,['backend/server.mjs'],{cwd:resolve(import.meta.dirname,'../..'),env:{...process.env,DB_PATH:file,PORT:String(port),NODE_ENV:'test',PAYMENT_BANK_NAME:'',PAYMENT_BANK_ACCOUNT:'',PAYMENT_BANK_HOLDER:''},stdio:['ignore','pipe','pipe']});
 for(let n=0;n<80;n++){try{if((await fetch(base+'/api/health')).ok)break;}catch{}await new Promise(r=>setTimeout(r,60));}
 renter=await login('renter@demo.test');owner=await login('owner@demo.test');admin=await login('admin@drivelux.local');
 other=(await post('/api/auth/register',{fullName:'Other Account',phone:'0901234567',email:'other.checkout@test.local',password:'Test@123456',role:'RENTER'})).cookie;
 assert.ok(other);
});
after(async()=>{if(server&&server.exitCode===null){server.kill();await new Promise(r=>server.once('exit',r));}rmSync(directory,{recursive:true,force:true});});
test('All four payment choices persist without creating a completed charge',async()=>{
 for(const timing of ['BEFORE_PICKUP','AT_PICKUP'])for(const method of ['CASH','BANK_TRANSFER']){
  const b=await createBooking();const r=await choose(b,timing,method);assert.equal(r.status,200);
  const saved=r.body.booking;
  assert.equal(saved.payment_method,method);assert.equal(saved.payment_timing,timing);assert.equal(saved.payment_status,'UNPAID');assert.equal(saved.paid_at,null);
  assert.equal(saved.status,timing==='AT_PICKUP'?'CONFIRMED':'PENDING_PAYMENT');assert.equal(saved.paymentSummary.paidAmount,0);assert.equal(saved.paymentSummary.remainingAmount,b.total_amount);
  assert.equal(saved.payments.length,0);assert.equal(saved.payment_deadline,timing==='AT_PICKUP'?null:b.start_at);
  assert.equal((await choose(b,timing,method)).status,200);
 }
});
test('Only the booking renter can choose; invalid and forged inputs cannot change amounts',async()=>{
 const b=await createBooking();
 for(const cookie of [owner,admin,other])assert.equal((await choose(b,'AT_PICKUP','CASH',cookie)).status,403);
 assert.equal((await post(`/api/bookings/${b.id}/payment-choice`,{timing:'AT_PICKUP',method:'CASH'})).status,401);
 assert.equal((await choose(b,'TOMORROW','CARD')).status,400);
 const r=await post(`/api/bookings/${b.id}/payment-choice`,{timing:'AT_PICKUP',method:'CASH',totalAmount:1,paid_at:new Date().toISOString(),payment_status:'PAID'},renter);
 assert.equal(r.body.booking.total_amount,b.total_amount);assert.equal(r.body.booking.paid_at,null);
 assert.equal((await post(`/api/bookings/${b.id}/pay-demo`,{},renter)).status,409);
});
test('A payment choice is unavailable before the owner approves',async()=>{
 const startAt=new Date(Date.now()+140*86400000).toISOString();
 const r=await post('/api/bookings',{carId:2,startAt,endAt:new Date(Date.parse(startAt)+86400000).toISOString(),deliveryMethod:'PICKUP'},renter);
 assert.equal(r.body.booking.status,'PENDING_OWNER');assert.equal((await choose(r.body.booking,'AT_PICKUP','CASH')).status,409);
});
test('Pay at pickup keeps availability blocked without creating paid revenue; cancellation frees it without refund',async()=>{
 const b=await createBooking();await choose(b,'AT_PICKUP','CASH');
 const db=new DatabaseSync(file);db.prepare("UPDATE bookings SET owner_deadline='2020-01-01T00:00:00.000Z' WHERE id=?").run(b.id);db.close();
 const saved=await request(`/api/bookings/${b.id}`,{cookie:renter});assert.equal(saved.body.booking.status,'CONFIRMED');
 const quote=await request(`/api/cars/1/quote?start=${encodeURIComponent(b.start_at)}&end=${encodeURIComponent(b.end_at)}`);assert.equal(quote.body.available,false);
 const preview=await request(`/api/bookings/${b.id}/cancel-preview`,{cookie:renter});assert.equal(preview.body.refund,0);
 const cancelled=await post(`/api/bookings/${b.id}/cancel`,{reason:'Changed plans'},renter);assert.equal(cancelled.body.booking.refunded_amount,0);assert.equal(cancelled.body.booking.payments.length,0);
 const reopened=await request(`/api/cars/1/quote?start=${encodeURIComponent(b.start_at)}&end=${encodeURIComponent(b.end_at)}`);assert.equal(reopened.body.available,true);
 assert.equal((await choose(b,'AT_PICKUP','CASH')).status,409);assert.equal((await confirm(b)).status,409);
 const rebook=await post(`/api/bookings/${b.id}/rebook`,{startAt:b.start_at,endAt:b.end_at,deliveryMethod:'PICKUP'},renter);
 assert.equal(rebook.status,201);assert.equal(rebook.body.booking.payment_method,null);assert.equal(rebook.body.booking.payment_status,'UNPAID');
});
test('Cash before pickup can only be receipted by the correct owner or admin, for the exact VND amount',async()=>{
 const b=await createBooking();await choose(b,'BEFORE_PICKUP','CASH');
 assert.equal((await confirm(b,renter)).status,403);assert.equal((await confirm(b,other)).status,403);
 assert.equal((await confirm(b,owner,{amount:1})).status,400);assert.equal((await confirm(b,owner,{received:false})).status,400);
 const responses=await Promise.all([confirm(b),confirm(b)]);assert.ok(responses.every(r=>r.status===200));
 const saved=responses.at(-1).body.booking;assert.equal(saved.payment_status,'PAID');assert.equal(saved.status,'CONFIRMED');
 assert.equal(saved.payments.filter(p=>p.type==='CHARGE'&&p.status==='COMPLETED').length,1);assert.equal(saved.paymentSummary.remainingAmount,0);
 assert.equal((await choose(b,'AT_PICKUP','BANK_TRANSFER')).status,409);
});
test('Pay-at-pickup cannot be collected too early; unpaid handover is blocked',async()=>{
 const b=await createBooking();await choose(b,'AT_PICKUP','CASH');assert.equal((await confirm(b)).status,409);
 const near=await createBooking({soon:true,carId:2});await choose(near,'AT_PICKUP','CASH');
 assert.equal((await inspect(near,renter)).status,409);assert.equal((await inspect(near,owner)).status,409);
 assert.equal((await confirm(near)).status,200);assert.equal((await inspect(near,owner)).status,200);
 const signed=await inspect(near,renter);assert.equal(signed.status,200);assert.equal(signed.body.booking.status,'ACTIVE');
});
test('Bank settings require admin, validate fields and are snapshotted on the booking',async()=>{
 assert.equal((await post('/api/admin/payment-settings',{bankName:'TEST BANK',accountNumber:'1234567890',accountHolder:'TEST ONLY'},renter)).status,403);
 assert.equal((await post('/api/admin/payment-settings',{bankName:'TEST BANK',accountNumber:'abc',accountHolder:'TEST ONLY'},admin)).status,400);
 const b=await createBooking();await choose(b,'BEFORE_PICKUP','BANK_TRANSFER');
 assert.equal((await post(`/api/bookings/${b.id}/report-transfer`,{reference:'TEST-REF'},renter)).status,409);
 const settings=await post('/api/admin/payment-settings',{bankName:'TEST BANK',accountNumber:'1234567890',accountHolder:'TEST ONLY'},admin);assert.equal(settings.status,200);
 await choose(b,'BEFORE_PICKUP','CASH');const selection=await choose(b,'BEFORE_PICKUP','BANK_TRANSFER');assert.equal(selection.body.booking.paymentSummary.bank.accountNumber,'1234567890');
 await post('/api/admin/payment-settings',{bankName:'OTHER TEST BANK',accountNumber:'9876543210',accountHolder:'OTHER TEST ONLY'},admin);
 const old=await request(`/api/bookings/${b.id}`,{cookie:renter});assert.equal(old.body.booking.paymentSummary.bank.accountNumber,'1234567890');
});
test('Transfer notification stays pending; duplicate reports and receipt confirmation are idempotent',async()=>{
 const b=await createBooking();await choose(b,'BEFORE_PICKUP','BANK_TRANSFER');
 const path=`/api/bookings/${b.id}/report-transfer`;
 assert.equal((await post(path,{reference:''},renter)).status,400);assert.equal((await post(path,{reference:'TEST'},owner)).status,403);
 const results=await Promise.all([post(path,{reference:'TEST-REF'},renter),post(path,{reference:'TEST-REF'},renter)]);assert.ok(results.every(r=>r.status===200));
 const saved=results.at(-1).body.booking;assert.equal(saved.payment_status,'AWAITING_CONFIRMATION');assert.equal(saved.paid_at,null);assert.equal(saved.payments.length,1);assert.equal(saved.payments[0].status,'PENDING');
 assert.equal((await choose(b,'AT_PICKUP','CASH')).status,409);
 const verified=await confirm(b,admin);assert.equal(verified.body.booking.payment_status,'PAID');assert.equal(verified.body.booking.payments.length,1);assert.equal(verified.body.booking.payments[0].provider,'MANUAL_BANK_TRANSFER');
 const oldAmount=verified.body.booking.total_amount;
 const fx=await request(`/api/bookings/${b.id}/conversion?currency=VND`,{cookie:renter});assert.equal(fx.body.amounts.total,oldAmount);
 assert.equal((await request(`/api/bookings/${b.id}/conversion?currency=USD`,{cookie:other})).status,403);
 assert.equal((await request(`/api/bookings/${b.id}/conversion?currency=XXX`,{cookie:renter})).status,400);
});
test('Unverified transfers can be rejected and retried; cancellation closes pending charges without fictitious refunds',async()=>{
 const b=await createBooking();await choose(b,'BEFORE_PICKUP','BANK_TRANSFER');
 await post(`/api/bookings/${b.id}/report-transfer`,{reference:'TEST'},renter);
 assert.equal((await post(`/api/bookings/${b.id}/reject-transfer`,{reason:'Missing funds'},renter)).status,403);
 const rejected=await post(`/api/bookings/${b.id}/reject-transfer`,{reason:'Missing funds'},owner);assert.equal(rejected.body.booking.payment_status,'UNPAID');
 const retry=await post(`/api/bookings/${b.id}/report-transfer`,{reference:'NEW TEST'},renter);assert.equal(retry.body.booking.payments.length,1);assert.equal(retry.body.booking.payments[0].status,'PENDING');
 const cancelled=await post(`/api/bookings/${b.id}/cancel`,{reason:'Cancelled'},renter);assert.equal(cancelled.body.booking.refunded_amount,0);assert.equal(cancelled.body.booking.payments[0].status,'FAILED');
 assert.equal(cancelled.body.booking.payments.filter(p=>p.type==='REFUND').length,0);
});
test('Before-pickup payment expires at its deadline and releases availability without receipt',async()=>{
 const b=await createBooking();await choose(b,'BEFORE_PICKUP','BANK_TRANSFER');
 await post(`/api/bookings/${b.id}/report-transfer`,{reference:'EXPIRING TEST'},renter);
 const db=new DatabaseSync(file);db.prepare("UPDATE bookings SET payment_deadline='2020-01-01T00:00:00.000Z' WHERE id=?").run(b.id);db.close();
 const r=await request(`/api/bookings/${b.id}`,{cookie:renter});assert.equal(r.body.booking.status,'EXPIRED');assert.equal(r.body.booking.paid_at,null);assert.equal(r.body.booking.payment_status,'UNPAID');assert.equal(r.body.booking.payments[0].status,'FAILED');assert.equal((await confirm(b)).status,409);
});
test('Checkout migration preserves legacy rows, paid dates and amounts and can run twice',()=>{
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE users(id INTEGER PRIMARY KEY);CREATE TABLE bookings(id INTEGER PRIMARY KEY,total_amount INTEGER,paid_at TEXT); INSERT INTO bookings VALUES(1,1234567,'2026-01-01T00:00:00Z'),(2,700000,NULL)");
 migrateCheckout(db);migrateCheckout(db);
 const paid=db.prepare('SELECT * FROM bookings WHERE id=1').get();const unpaid=db.prepare('SELECT * FROM bookings WHERE id=2').get();
 assert.equal(paid.total_amount,1234567);assert.equal(paid.payment_status,'PAID');assert.equal(paid.payment_method,null);assert.equal(unpaid.payment_status,'UNPAID');db.close();
});

test('Bank transfer at pickup can be reported and confirmed in the handover window', async()=>{
 const b=await createBooking({soon:true,carId:1});await choose(b,'AT_PICKUP','BANK_TRANSFER');
 const reported=await post(`/api/bookings/${b.id}/report-transfer`,{reference:'TEST AT PICKUP'},renter);assert.equal(reported.status,200);assert.equal(reported.body.booking.status,'CONFIRMED');assert.equal(reported.body.booking.paid_at,null);
 const done=await confirm(b);assert.equal(done.status,200);assert.equal(done.body.booking.payment_status,'PAID');assert.equal(done.body.booking.payments.filter(p=>p.type==='CHARGE'&&p.status==='COMPLETED').length,1);
});
