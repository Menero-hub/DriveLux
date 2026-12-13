import { prepareFixture } from '../fixtures/database.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
const temp=mkdtempSync(join(tmpdir(),'drivelux-v16-'));
const dbPath=join(temp,'app.sqlite');
let child,base;
async function req(path,cookie=null,data=null) {
    const res=await fetch(base+path,{method:data===null?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===null?{}:{'Content-Type':'application/json'})},body:data===null?undefined:JSON.stringify(data)});
    return {status:res.status,body:await res.json(),cookie:res.headers.get('set-cookie')?.split(';')[0]};
}
async function login(email) { const result=await req('/api/auth/login',null,{email,password:'Admin@123456'});assert.equal(result.status,200);return result.cookie; }
const dates=(offset=10)=>({startAt:new Date(Date.now()+offset*86400000).toISOString(),endAt:new Date(Date.now()+(offset+2)*86400000).toISOString()});
before(async()=>{
    const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));base=`http://127.0.0.1:${port}`;
    prepareFixture(dbPath);
    child=spawn(process.execPath,['backend/server.mjs'],{cwd:resolve(import.meta.dirname,'../..'),env:{...process.env,PORT:String(port),DB_PATH:dbPath,NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
    let trace='';child.stderr.on('data',d=>trace+=d);
    for(let i=0;i<100;i++){if(child.exitCode!==null)throw new Error(trace);try{if((await fetch(base+'/api/health')).ok)return;}catch{}await new Promise(r=>setTimeout(r,50));}throw new Error(trace);
});
after(async()=>{child?.kill();await new Promise(r=>setTimeout(r,150));rmSync(temp,{force:true,recursive:true});});

test('Airport catalog counts and filtering come from eligible cars rather than hardcoded marketing totals',async()=>{
    const catalog=await req('/api/airports');assert.equal(catalog.status,200);assert.equal(catalog.body.airports.length,4);
    for(const airport of catalog.body.airports){const list=await req('/api/cars?airport='+airport.id);assert.equal(list.body.total,airport.carCount);assert.ok(list.body.cars.every(car=>car.airports.some(a=>a.id===airport.id)));}
    assert.equal((await req('/api/cars?airport=HAN')).body.total,4);
    assert.equal((await req('/api/cars?airport=SGN-T3')).body.total,2);
    assert.equal((await req('/api/cars?airport=NONE')).body.total,0);
    assert.equal((await req('/api/airports?start='+encodeURIComponent(dates().startAt))).status,400);
});

test('Owner signup is a separate validated action; unknown users and administrators cannot enroll',async()=>{
    const payload={fullName:'New Host',phone:'0901234567',city:'Hà Nội',acceptTerms:true};
    assert.equal((await req('/api/owner/onboard',null,payload)).status,401);
    const admin=await login('admin@drivelux.local');assert.equal((await req('/api/owner/onboard',admin,payload)).status,403);
    assert.equal((await req('/api/auth/switch-role',admin,{role:'OWNER'})).status,403);
    const direct=await req('/api/auth/register',null,{...payload,email:'direct-owner@example.test',password:'StrongPass@123',accountType:'OWNER'});assert.equal(direct.status,400);
    const user=await req('/api/auth/register',null,{...payload,email:'new-host@example.test',password:'StrongPass@123',accountType:'RENTER'});assert.equal(user.status,201);assert.equal(user.body.user.role,'RENTER');
    assert.equal((await req('/api/owner/cars',user.cookie)).status,403);
    assert.equal((await req('/api/auth/switch-role',user.cookie,{role:'OWNER'})).status,403);
    assert.equal((await req('/api/owner/onboard',user.cookie,{...payload,acceptTerms:false})).status,400);
    assert.equal((await req('/api/owner/onboard',user.cookie,{...payload,phone:'bad'})).status,400);
    assert.equal((await req('/api/owner/onboard',user.cookie,{...payload,city:'bad'})).status,400);
    const completed=await req('/api/owner/onboard',user.cookie,payload);assert.equal(completed.status,201);assert.equal(completed.body.user.id,user.body.user.id);assert.equal(completed.body.user.role,'OWNER');assert.equal(completed.body.user.verified,false);
    assert.deepEqual(completed.body.user.availableRoles,['RENTER','OWNER']);
    assert.equal((await req('/api/owner/cars',user.cookie)).status,200);
    assert.equal((await req('/api/owner/cars',user.cookie,{})).status,403);
    assert.equal((await req('/api/owner/onboard',user.cookie,payload)).status,200);
    const db=new DatabaseSync(dbPath);assert.equal(db.prepare('SELECT COUNT(*) n FROM owner_registrations WHERE user_id=?').get(user.body.user.id).n,1);db.close();
});

test('Enrollment preserves renter bookings; each mode is authorized server-side and profile edits do not change mode',async()=>{
    const renter=await login('renter@demo.test'),secondSession=await login('renter@demo.test');
    const trip=await req('/api/bookings',renter,{carId:1,...dates(30),deliveryMethod:'PICKUP'});assert.equal(trip.status,201);
    const before=trip.body.booking;
    const enrolled=await req('/api/owner/onboard',renter,{fullName:'Trần Minh Anh',phone:'0900000003',city:'Hà Nội',acceptTerms:true});assert.equal(enrolled.status,201);assert.equal(enrolled.body.user.verified,true);
    assert.equal((await req('/api/me/bookings',renter)).status,403);
    assert.equal((await req('/api/owner/cars',renter)).status,200);
    assert.equal((await req('/api/admin/users',renter)).status,403);
    assert.equal((await req('/api/auth/me',secondSession)).body.user.role,'RENTER');
    assert.equal((await req('/api/auth/switch-role',renter,{role:'ADMIN'})).status,403);
    const switched=await req('/api/auth/switch-role',renter,{role:'RENTER'});assert.equal(switched.status,200);assert.equal(switched.body.user.role,'RENTER');
    assert.equal((await req('/api/owner/cars',renter)).status,403);
    const original=await req('/api/bookings/'+before.id,renter);assert.equal(original.body.booking.reference,before.reference);assert.equal(original.body.booking.total_amount,before.total_amount);
    const profile=await req('/api/me/profile',renter,{fullName:'Trần Minh Anh Updated',phone:'0900000003',role:'ADMIN',isOwner:false});assert.equal(profile.body.user.role,'RENTER');assert.equal(profile.body.user.ownerRegistered,true);
    assert.equal((await req('/api/auth/me',renter)).body.user.role,'RENTER');
    const owner=await login('owner@demo.test');await req('/api/auth/switch-role',owner,{role:'RENTER'});
    assert.equal((await req('/api/bookings',owner,{carId:1,...dates(35),deliveryMethod:'PICKUP'})).status,403);
});

test('Airport quotes and booking validation reject unavailable destinations, invalid terminals and flight times',async()=>{
    const d=dates(50), query=new URLSearchParams({start:d.startAt,end:d.endAt,deliveryMethod:'AIRPORT',airportId:'HAN',airportTerminal:'T2'});
    const quoted=await req('/api/cars/1/quote?'+query);assert.equal(quoted.status,200);assert.equal(quoted.body.price.deliveryFee,300000);assert.equal(quoted.body.price.airport.terminal,'T2');
    query.set('airportId','SGN');assert.equal((await req('/api/cars/1/quote?'+query)).status,400);
    query.set('airportId','HAN');query.set('airportTerminal','T99');assert.equal((await req('/api/cars/1/quote?'+query)).status,400);
    const customer=await login('renter@demo.test');await req('/api/auth/switch-role',customer,{role:'RENTER'});
    const payload={carId:1,...d,deliveryMethod:'AIRPORT',airportId:'HAN',airportTerminal:'T1'};
    for(const variation of [{airportId:'SGN'},{airportId:'fake'},{airportTerminal:'T3'},{flightNumber:'<script>'},{arrivalAt:'not-a-date'},{arrivalAt:new Date(Date.parse(d.startAt)+60000).toISOString()}])assert.equal((await req('/api/bookings',customer,{...payload,...variation})).status,400);
});

test('Airport fee is recalculated server-side; airport, terminal and flight details are snapshotted with the order',async()=>{
    const renter=await login('renter@demo.test');await req('/api/auth/switch-role',renter,{role:'RENTER'});
    const d=dates(60),arrivalAt=new Date(Date.parse(d.startAt)-3600000).toISOString();
    const created=await req('/api/bookings',renter,{carId:1,...d,deliveryMethod:'AIRPORT',airportId:'HAN',airportTerminal:'T2',flightNumber:'vn123',arrivalAt,deliveryFee:1,totalAmount:1,airportName:'Forged name'});assert.equal(created.status,201);
    const b=created.body.booking;assert.equal(b.airport_id,'HAN');assert.equal(b.airport_name,'Nội Bài');assert.equal(b.airport_terminal,'T2');assert.equal(b.flight_number,'VN123');assert.equal(b.arrival_at,arrivalAt);assert.equal(b.delivery_fee,300000);
    assert.equal(b.total_amount,b.base_price+b.service_fee+b.insurance_fee+b.delivery_fee+b.deposit);
    const owner=await login('owner@demo.test');assert.equal((await req('/api/bookings/'+b.id,owner)).body.booking.airport_name,'Nội Bài');
    const other=await login('owner2@demo.test');assert.equal((await req('/api/bookings/'+b.id,other)).status,403);
    const updated=await req('/api/owner/cars/1/airports',owner,{airports:[{airportId:'HAN',fee:420000}]});assert.equal(updated.status,200);
    assert.equal((await req('/api/bookings/'+b.id,renter)).body.booking.delivery_fee,300000);
    const filtered=await req('/api/cars?'+new URLSearchParams({airport:'HAN',start:d.startAt,end:d.endAt}));assert.equal(filtered.body.total,3);
    const catalog=await req('/api/airports?'+new URLSearchParams({start:d.startAt,end:d.endAt}));assert.equal(catalog.body.airports.find(a=>a.id==='HAN').carCount,3);
    assert.equal((await req('/api/bookings/'+b.id+'/cancel',renter,{reason:'Change plans'})).status,200);
    const rebook=await req('/api/bookings/'+b.id+'/rebook',renter,{...d,deliveryMethod:'AIRPORT',airportId:'HAN',airportTerminal:'T2',flightNumber:'VN124',arrivalAt});assert.equal(rebook.status,201);assert.notEqual(rebook.body.booking.id,b.id);assert.equal(rebook.body.booking.rebook_of,b.id);assert.equal(rebook.body.booking.delivery_fee,420000);assert.equal(rebook.body.booking.flight_number,'VN124');
    assert.equal((await req('/api/bookings/'+b.id,renter)).body.booking.status,'CANCELLED');
});

test('Only the owning account can configure airports; invalid updates are atomic and zero fee is supported',async()=>{
    const owner=await login('owner@demo.test'),other=await login('owner2@demo.test'),admin=await login('admin@drivelux.local');
    for(const cookie of [other,admin])assert.equal((await req('/api/owner/cars/1/airports',cookie,{airports:[]})).status,403);
    for(const airports of [[{airportId:'SGN',fee:1}],[{airportId:'HAN',fee:-1}],[{airportId:'HAN',fee:10.1}],[{airportId:'HAN',fee:0},{airportId:'HAN',fee:10}]])assert.equal((await req('/api/owner/cars/1/airports',owner,{airports})).status,400);
    assert.equal((await req('/api/cars/1')).body.car.airports[0].fee,420000);
    assert.equal((await req('/api/owner/cars/1/airports',owner,{airports:[{airportId:'HAN',fee:0}]})).status,200);
    const d=dates(80);const quote=await req('/api/cars/1/quote?'+new URLSearchParams({start:d.startAt,end:d.endAt,deliveryMethod:'AIRPORT',airportId:'HAN'}));assert.equal(quote.body.price.deliveryFee,0);assert.equal(quote.body.price.airport.name,'Nội Bài');
    assert.equal((await req('/api/owner/cars/1/airports',owner,{airports:[]})).status,200);
    assert.equal((await req('/api/cars/1')).body.car.airports.length,0);
    assert.equal((await req('/api/cars/1/quote?'+new URLSearchParams({start:d.startAt,end:d.endAt,deliveryMethod:'AIRPORT',airportId:'HAN'}))).status,400);
});

test('Logout invalidates the current session while an independent login remains active',async()=>{
    const first=await login('admin@drivelux.local'),second=await login('admin@drivelux.local');
    assert.equal((await req('/api/auth/me',first)).body.user.role,'ADMIN');
    assert.equal((await req('/api/auth/logout',first,{})).status,200);
    assert.equal((await req('/api/auth/me',first)).body.user,null);
    assert.equal((await req('/api/admin/users',first)).status,401);
    assert.equal((await req('/api/auth/me',second)).body.user.role,'ADMIN');
});
