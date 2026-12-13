import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {prepareFixture} from '../fixtures/database.mjs';

const directory=mkdtempSync(join(tmpdir(),'drivelux-revenue-'));
const file=join(directory,'test.sqlite');
prepareFixture(file);
process.env.DB_PATH=file;
const {carById,carData}=await import('../../backend/modules/vehicles/service.mjs');
const {handleAdminDashboard}=await import('../../backend/modules/admin/dashboard.mjs');
const db=new DatabaseSync(file);
test.after(()=>{db.close();try{rmSync(directory,{recursive:true,force:true});}catch{}});

const id=email=>db.prepare('SELECT id FROM users WHERE email=?').get(email).id;
const car=db.prepare('SELECT id,owner_id FROM cars ORDER BY id LIMIT 1').get();
const renter=id('renter@demo.test');
const booking=Number(db.prepare(`INSERT INTO bookings(reference,car_id,renter_id,start_at,end_at,status,rental_days,base_price,service_fee,insurance_fee,delivery_fee,deposit,total_amount)
 VALUES('TEST-REV',?,?,'2030-01-01T00:00:00Z','2030-01-02T00:00:00Z','COMPLETED',1,1000000,50000,100000,0,3000000,4150000)`).run(car.id,renter).lastInsertRowid);

test('Vehicle rating counts only the renter review',()=>{
 const add=db.prepare('INSERT INTO reviews(booking_id,author_id,car_id,rating) VALUES(?,?,?,?)');
 add.run(booking,renter,car.id,5);add.run(booking,car.owner_id,car.id,1);
 const data=carData(carById(car.id));
 assert.equal(data.rating,5);assert.equal(data.reviews,1);
});

test('Dashboard revenue excludes the deposit, including after a refund',async()=>{
 const revenue=async()=>{let body;await handleAdminDashboard({method:'GET'},{writeHead(){},end(v){body=JSON.parse(v);}},new URL('http://localhost/api/admin/stats'),{});return body.metrics.revenue;};
 const pay=db.prepare("INSERT INTO payments(booking_id,external_ref,type,amount,status) VALUES(?,?,?,?,'COMPLETED')");
 const start=await revenue();
 pay.run(booking,'T-CHARGE','CHARGE',4150000);
 assert.equal(await revenue()-start,1150000);
 pay.run(booking,'T-REFUND','REFUND',3575000);
 assert.equal(await revenue()-start,575000);
});
