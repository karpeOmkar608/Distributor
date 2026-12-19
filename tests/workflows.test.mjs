import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test, before, after } from 'node:test';
import { createDemo, demoAccounts, demoCall } from '../lib/demo.mjs';
import { csv, minor } from '../lib/format.ts';

let db;
before(async()=>{db=await createDemo();});
after(async()=>{await db?.close();});
const state=(role)=>demoCall(db,demoAccounts[role],'state');
const change=(role,operation,data)=>demoCall(db,demoAccounts[role],'mutation',[operation,JSON.stringify(data)]);
const check=(role,input)=>demoCall(db,demoAccounts[role],'checkout',[JSON.stringify(input)]);
const system=(call,params)=>demoCall(db,null,call,params,true);
const quote=(p,quantity)=>({id:p.id,price:p.price,unit:p.unit,pack_size:p.pack_size,pack_item:p.pack_item,quantity});

test('price lists, active promotions, and tenant reads use the signed-in membership',async()=>{
  const corner=await state('corner');
  const garden=await state('garden');
  assert.equal(corner.products.find(p=>p.sku==='BEV-101').price,36000);
  assert.equal(garden.products.find(p=>p.sku==='BEV-101').price,33000);
  assert.equal(corner.products.find(p=>p.sku==='SNK-118').price,39000);
  assert.equal(garden.products.find(p=>p.sku==='SNK-118').price,40000);
  assert.ok(corner.orders.length&&corner.invoices.length&&garden.orders.length&&garden.invoices.length);
  const other=garden.orders[0];
  assert.ok(corner.orders.every(o=>o.shop_id===corner.member.shop_id));
  assert.ok(garden.invoices.every(i=>i.shop_id===garden.member.shop_id));
  const ids=await db.transaction(async tx=>{
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[demoAccounts.corner]);
    return tx.query('select id from orders where shop_id=$1 union all select id from invoices where id=$2',[other.shop_id,garden.invoices[0].id]);
  });
  assert.equal(ids.rows.length,0);
  await assert.rejects(change('corner','decision',{id:other.id,decision:'accept'}),/not awaiting your approval/);
  await assert.rejects(change('corner','list',{name:'Unauthorized'}),/Staff access required/);
});

test('delivery day rolls forward at the configured local cutoff, including across weeks',async()=>{
  const corner=await state('corner');
  const route=corner.shops[0].route_id;
  const {rows:[r]}=await db.query(
    "select next_delivery($1,'Asia/Kolkata','2026-12-18 08:29:59+00')::text before, next_delivery($1,'Asia/Kolkata','2026-12-18 08:30:00+00')::text after",
    [route],
  );
  assert.deepEqual(r,{before:'2026-12-18',after:'2026-12-21'});
  const {id}=await change('staff','route',{name:'Unscheduled',days:[],cutoff:'14:00'});
  const {rows:[none]}=await db.query("select next_delivery($1,'Asia/Kolkata',now()) as day",[id]);
  assert.equal(none.day,null);
});

test('checkout re-quotes changed prices, blocks unavailable products and creates only one order on retry',async()=>{
  const corner=await state('corner');
  const product=corner.products.find(p=>p.sku==='BEV-101');
  const list=corner.lists[0].id;
  const input={key:randomUUID(),items:[quote(product,3)],delivery:corner.delivery};
  await change('staff','price',{list_id:list,product_id:product.id,amount:37000});
  const review=await check('corner',input);
  assert.equal(review.kind,'review');
  assert.equal(review.total,111000);
  assert.equal(review.items[0].changed,true);
  assert.equal((await state('corner')).orders.length,corner.orders.length);
  const updated={...input,items:[quote({...product,price:37000},3)]};
  const [first,second]=await Promise.all([check('corner',updated),check('corner',updated)]);
  assert.deepEqual(first,second);
  assert.equal(first.kind,'placed');
  const after=await state('corner');
  assert.equal(after.orders.length,corner.orders.length+1);
  assert.equal(after.orders.find(o=>o.id===first.id).lines[0].price,37000);
  const unavailable=after.products.find(p=>p.sku==='SNK-440');
  const blocked=await check('corner',{key:randomUUID(),items:[quote(unavailable,2)],delivery:after.delivery});
  assert.equal(blocked.kind,'review');
  assert.equal(blocked.items[0].available,false);
  await assert.rejects(check('corner',{key:randomUUID(),items:[quote({...product,price:37000},1)],delivery:after.delivery}),/minimum/);
});

test('staff cannot fulfill a revision before retailer acceptance and original quantities remain',async()=>{
  const garden=await state('garden');
  const order=garden.orders.find(o=>o.status==='Submitted');
  const quantities=Object.fromEntries(order.lines.map((line,i)=>[line.product_id,i===0?line.quantity-1:line.quantity]));
  await change('staff','revision',{id:order.id,quantities});
  await assert.rejects(change('staff','transition',{id:order.id,status:'Packed'}),/not allowed/);
  await assert.rejects(change('corner','decision',{id:order.id,decision:'accept'}),/not awaiting/);
  await change('garden','decision',{id:order.id,decision:'accept'});
  const o=(await state('staff')).orders.find(x=>x.id===order.id);
  assert.equal(o.status,'Confirmed');
  assert.equal(o.revision_decision,'accepted');
  assert.equal(o.lines[0].proposed,o.lines[0].quantity-1);
  assert.ok(o.revision_total<o.total);
  await change('staff','schedule',{id:o.id,delivery_day:garden.today});
  assert.equal((await state('garden')).orders.find(x=>x.id===o.id).delivery_day,garden.today);
  for(const status of ['Packed','Out for delivery','Delivered']) await change('staff','transition',{id:o.id,status});
  assert.equal((await state('garden')).orders.find(x=>x.id===o.id).status,'Delivered');
});

test('overlapping offers are rejected and adjacent windows are allowed',async()=>{
  const s=await state('staff');
  const o=s.offers.find(o=>o.amount===39000);
  const localStamp=(iso)=>new Intl.DateTimeFormat('sv-SE',{timeZone:s.distributor.time_zone,dateStyle:'short',timeStyle:'medium'}).format(new Date(iso)).replace(' ','T');
  const input={list_id:o.list_id,product_id:o.product_id,amount:35500};
  await assert.rejects(change('staff','offer',{...input,starts_at:localStamp(o.starts_at),ends_at:localStamp(o.ends_at)}),/overlaps/);
  await change('staff','offer',{...input,starts_at:localStamp(new Date(Date.parse(o.ends_at)+1000).toISOString()),ends_at:localStamp(new Date(Date.parse(o.ends_at)+86400000).toISOString())});
});

test('payments update balances and daily live/dry-run reminders are idempotent',async()=>{
  const corner=await state('corner');
  const invoice=corner.invoices[0];
  await change('staff','payment',{invoice_id:invoice.id,amount:10000,reference:'TEST-PARTIAL',paid_on:corner.today});
  const updated=(await state('corner')).invoices[0];
  assert.equal(updated.paid,invoice.paid+10000);
  assert.ok(updated.payments.some(p=>p.reference==='TEST-PARTIAL'));
  assert.ok((await system('reminder_candidates')).some(x=>x.invoice_id===invoice.id));
  assert.equal((await system('reminder_claim',[invoice.id,true])).balance,invoice.amount-updated.paid);
  assert.equal(await system('reminder_claim',[invoice.id,true]),null);
  const claim=await system('reminder_claim',[invoice.id,false]);
  assert.equal(await system('reminder_claim',[invoice.id,false]),null);
  assert.equal(await system('reminder_balance',[invoice.id]),invoice.amount-updated.paid);
  await system('reminder_finish',[invoice.id,claim.day,false,'test failed']);
  assert.equal((await system('reminder_claim',[invoice.id,false])).key,claim.key);
  await system('reminder_finish',[invoice.id,claim.day,true,'test sent']);
  assert.equal(await system('reminder_claim',[invoice.id,false]),null);
  await assert.rejects(change('staff','payment',{invoice_id:invoice.id,amount:invoice.amount,reference:'TEST-OVER',paid_on:corner.today}),/cannot exceed/);
  await change('staff','payment',{invoice_id:invoice.id,amount:invoice.amount-updated.paid,reference:'TEST-BALANCE',paid_on:corner.today});
  assert.equal(await system('reminder_balance',[invoice.id]),0);
  assert.ok(!(await system('reminder_candidates')).some(x=>x.invoice_id===invoice.id));
  assert.equal(await system('reminder_claim',[invoice.id,false]),null);
});

test('exports quote commas, escape spreadsheet formulas and retain numeric amounts',()=>{
  assert.equal(csv([['Invoice','Shop','Net'],['=1+1','Garden, Market',-100]]),'\ufeff"Invoice","Shop","Net"\r\n"\'=1+1","Garden, Market","-100"');
  assert.equal(minor('0.29'),29);
  assert.throws(()=>minor('4.001'));
});


