import { prepareFixture } from '../fixtures/database.mjs';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, extname } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { createDatabase } from '../fixtures/database.mjs';
import { legacyAssetPaths } from '../../backend/media/asset-paths.mjs';
import { templateManifest } from '../../frontend/js/core/template-manifest.js';

const root=resolve(import.meta.dirname,'../..');
const temp=mkdtempSync(join(tmpdir(),'drivelux-structure-'));
let child,base,exited;
const files=directory=>readdirSync(directory,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?files(join(directory,entry.name)):[join(directory,entry.name)]);

before(async()=>{
 const probe=createServer();await new Promise(done=>probe.listen(0,'127.0.0.1',done));const port=probe.address().port;await new Promise(done=>probe.close(done));
 base=`http://127.0.0.1:${port}`;
 prepareFixture(join(temp,'web.sqlite'));
 child=spawn(process.execPath,[join(root,'backend/server.mjs')],{cwd:temp,env:{...process.env,PORT:String(port),DB_PATH:join(temp,'web.sqlite'),NODE_ENV:'test'},stdio:['ignore','pipe','pipe']});
 exited=once(child,'exit');let trace='';child.stderr.on('data',data=>trace+=data.toString());
 for(let i=0;i<100;i++){if(child.exitCode!==null)throw new Error(trace);try{if((await fetch(base+'/api/health')).ok)return;}catch{}await new Promise(done=>setTimeout(done,50));}
 throw new Error('Server did not start: '+trace);
});
after(async()=>{child?.kill();if(exited)await exited;rmSync(temp,{recursive:true,force:true});});

test('All frontend modules, HTML templates and CSS load from their new public URLs',async()=>{
 const entry=await fetch(base+'/');const html=await entry.text();assert.equal(entry.status,200);assert.match(html,/\/js\/main.js\?v=1.8.1/);assert.match(html,/\/css\/main.css\?v=1.8.1/);
 const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
 for(const file of files(join(root,'frontend')).filter(f=>mime[extname(f)])){
  const url='/'+file.slice(join(root,'frontend').length+1).replaceAll('\\','/');const result=await fetch(base+url);
  assert.equal(result.status,200,url);assert.ok(result.headers.get('content-type').startsWith(mime[extname(file)]),url);assert.equal(await result.text(),readFileSync(file,'utf8'),url);
 }
 assert.ok(templateManifest.length>=30);
});

test('Five additional car models each have three distinct images and a matching cover',async()=>{
 const expected=[[4,'mercedes-c200'],[5,'hyundai-santa-fe'],[6,'honda-civic'],[7,'kia-carnival'],[8,'bmw-320i']];
 for(const [id,slug]of expected){
  const {car}=await(await fetch(base+`/api/cars/${id}`)).json();assert.equal(car.images.length,3);assert.equal(car.image,car.images[0].url);
  const bytes=[];
  for(const photo of car.images){assert.ok(photo.url.startsWith(`/picture/cars/${slug}/`));const response=await fetch(base+photo.url);assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/webp');bytes.push(Buffer.from(await response.arrayBuffer()));}
  assert.equal(new Set(car.images.map(p=>p.caption)).size,3);assert.equal(new Set(bytes.map(b=>b.toString('base64'))).size,3);
 }
 const {car:mazda}=await(await fetch(base+'/api/cars/2')).json();assert.equal(mazda.images.length,2);
});

test('Legacy asset links redirect to canonical paths and retain the same content',async()=>{
 for(const [oldPath,newPath]of Object.entries(legacyAssetPaths)){
  const redirect=await fetch(base+oldPath,{redirect:'manual'});assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),newPath);
  const [oldResult,newResult]=await Promise.all([fetch(base+oldPath),fetch(base+newPath)]);assert.equal(oldResult.status,200);assert.deepEqual(Buffer.from(await oldResult.arrayBuffer()),Buffer.from(await newResult.arrayBuffer()));
 }
 for(const [oldPath,newPath]of [['/app.js','/js/main.js'],['/style.css','/css/main.css']]){
  const response=await fetch(base+oldPath+'?v=1.3.0',{redirect:'manual'});assert.equal(response.status,308);assert.equal(response.headers.get('location'),newPath+'?v=1.3.0');
 }
});

test('Static serving does not expose backend code, databases or private configuration',async()=>{
 for(const path of ['/backend/server.mjs','/backend/database/schema/01-accounts.sql','/data/drivelux.sqlite','/.env','/package.json','/docs/README.md','/frontend/js/main.js','/js/missing.js','/html/'])assert.equal((await fetch(base+path)).status,404,path);
 for(const path of ['/cars/7','/account','/owner','/admin'])assert.equal((await fetch(base+path)).status,200,path);
 const head=await fetch(base+'/picture/cars/kia-carnival/front.webp',{method:'HEAD'});assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);
});

test('Upgrading legacy media preserves accounts, bookings, payments, prices and custom pictures',()=>{
 const filename=join(temp,'upgrade.sqlite');let db=createDatabase(filename);
 db.exec("DELETE FROM schema_migrations WHERE name IN ('2026_11_v14_asset_paths','2026_11_v14_additional_vehicle_galleries'); DELETE FROM car_images WHERE car_id>=4;");
 for(const id of [4,5,6,7,8])db.prepare('UPDATE cars SET image=? WHERE id=?').run(`/assets/cars/car-${id}.svg`,id);
 db.prepare('UPDATE cars SET image=?,price_day=? WHERE id=5').run('https://images.unsplash.com/custom-preserved',1790000);
 db.prepare('INSERT INTO car_images(car_id,url,caption,sort_order) VALUES(5,?,?,0)').run('https://images.unsplash.com/custom-preserved','Custom owner image');
 db.prepare('UPDATE cars SET price_day=? WHERE id=4').run(2789000);
 db.prepare('UPDATE users SET full_name=?,phone=? WHERE id=3').run('Existing Profile','0987123456');
 db.prepare('INSERT INTO favorites(user_id,car_id) VALUES(3,7)').run();
 const start=new Date(Date.now()+864000000).toISOString(),end=new Date(Date.now()+950400000).toISOString();
 db.prepare(`INSERT INTO bookings(reference,car_id,renter_id,start_at,end_at,status,rental_days,base_price,service_fee,insurance_fee,delivery_fee,deposit,total_amount,delivery_method) VALUES('UPGRADE-KEEP',4,3,?,?,'CANCELLED',1,2600000,130000,260000,0,7000000,9990000,'PICKUP')`).run(start,end);
 const bookingId=db.prepare("SELECT id FROM bookings WHERE reference='UPGRADE-KEEP'").get().id;
 db.prepare("INSERT INTO payments(booking_id,external_ref,type,amount,status,provider) VALUES(?,'UPGRADE-PAYMENT','CHARGE',9990000,'COMPLETED','DEMO')").run(bookingId);
 const tables=['users','bookings','payments','settings','favorites','maintenance','inspections','reviews','audit_log','sessions'];
 const before=Object.fromEntries(tables.map(table=>[table,db.prepare('SELECT * FROM '+table).all()]));
 const carBefore=db.prepare('SELECT * FROM cars').all().map(({image,...rest})=>rest);db.close();db=createDatabase(filename);
 for(const table of tables)assert.deepEqual(db.prepare('SELECT * FROM '+table).all(),before[table],table);
 assert.deepEqual(db.prepare('SELECT * FROM cars').all().map(({image,...rest})=>rest),carBefore);
 assert.equal(db.prepare('SELECT image FROM cars WHERE id=5').get().image,'https://images.unsplash.com/custom-preserved');
 assert.equal(db.prepare('SELECT caption FROM car_images WHERE car_id=5').get().caption,'Custom owner image');
 for(const id of [4,6,7,8])assert.equal(db.prepare('SELECT COUNT(*) AS n FROM car_images WHERE car_id=?').get(id).n,3);
 const galleries=db.prepare('SELECT * FROM car_images ORDER BY id').all();const markers=db.prepare('SELECT * FROM schema_migrations ORDER BY name').all();db.close();db=createDatabase(filename);
 assert.deepEqual(db.prepare('SELECT * FROM car_images ORDER BY id').all(),galleries);assert.deepEqual(db.prepare('SELECT * FROM schema_migrations ORDER BY name').all(),markers);db.close();
});
