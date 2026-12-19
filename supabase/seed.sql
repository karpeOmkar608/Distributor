-- Reset only on a local or disposable pilot database. Demo users are pre-created in embedded mode.
insert into auth.users(id, aud, role, email, email_confirmed_at, phone, phone_confirmed_at, created_at, updated_at)
select id, 'authenticated', 'authenticated', email, now(), phone,
  case when phone is not null then now() end, now(), now()
from (values
 ('10000000-0000-4000-8000-000000000001'::uuid,'staff@supplyline.example',null),
 ('10000000-0000-4000-8000-000000000002'::uuid,'corner@supplyline.example','919000000001'),
 ('10000000-0000-4000-8000-000000000003'::uuid,'garden@supplyline.example','919000000002')
) as u(id,email,phone)
where not exists(select 1 from auth.users where auth.users.id=u.id);

insert into distributors(id,name,minimum) values('20000000-0000-4000-8000-000000000001','Northstar Wholesale',50000);
insert into routes(id,distributor_id,name,days,cutoff) values
('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','North Loop','{1,3,5}','14:00'),
('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Central Market','{2,4,6}','12:00');
insert into price_lists(id,distributor_id,name,is_default) values
('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Standard wholesale',true),
('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Preferred retailer',false);
insert into shops(id,distributor_id,name,address,phone,terms,route_id,price_list_id) values
('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','The Corner Store','24 Park Road, Pune','+919000000001',14,'30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001'),
('50000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Garden Market','12 Market Lane, Pune','+919000000002',21,'30000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002');
insert into members(user_id,distributor_id,role,label,shop_id) values
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','staff','Alex Morgan',null),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','retailer','The Corner Store','50000000-0000-4000-8000-000000000001'),
('10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','retailer','Garden Market','50000000-0000-4000-8000-000000000002');
insert into products(id,distributor_id,sku,name,category,unit,pack_size,pack_item,available,featured,is_new)
select ('60000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'20000000-0000-4000-8000-000000000001',sku,name,category,unit,pack,item,active,featured,fresh from (values
(1,'BEV-101','Sparkling Water 500 ml','Beverages','case',24,'bottles',true,true,false),
(2,'BEV-204','Alphonso Mango Juice','Beverages','case',12,'bottles',true,false,true),
(3,'PAN-305','Premium Basmati Rice','Pantry','bag',10,'packs',true,true,false),
(4,'SNK-118','Classic Salted Chips','Snacks','carton',24,'bags',true,true,false),
(5,'PAN-409','Cold Pressed Mustard Oil','Pantry','case',12,'bottles',true,false,false),
(6,'HOM-042','Everyday Dishwash Gel','Household','case',12,'bottles',true,false,true),
(7,'SNK-440','Roasted Masala Peanuts','Snacks','carton',20,'packs',false,false,false),
(8,'BEV-309','Nimbu Soda 300 ml','Beverages','case',24,'bottles',true,false,false),
(9,'PAN-520','Organic Toor Dal','Pantry','bag',10,'packs',true,false,false)
) p(n,sku,name,category,unit,pack,item,active,featured,fresh);
insert into prices(distributor_id,list_id,product_id,amount)
select p.distributor_id,l.id,p.id,v.amount-(case when l.is_default then 0 else 3000 end)
from products p join price_lists l using(distributor_id)
join (values('BEV-101',36000),('BEV-204',48000),('PAN-305',115000),('SNK-118',43000),('PAN-409',128000),
  ('HOM-042',54000),('SNK-440',38000),('BEV-309',33600),('PAN-520',91000)) v(sku,amount) using(sku);
insert into offers(distributor_id,list_id,product_id,amount,starts_at,ends_at) values
('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000004',
 39000,now()-interval '2 days',now()+interval '30 days'),
('20000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001',
 21000,now()-interval '10 days',now()-interval '2 days');

insert into orders(id,number,distributor_id,shop_id,route_id,checkout_key,created_at,delivery_day,status,total,revision_total)
select ('70000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,1040+n,s.distributor_id,s.id,s.route_id,gen_random_uuid(),
 now()-make_interval(hours=>hours), (now() at time zone 'Asia/Kolkata')::date+delivery,status,total,revision
from (values
(8,2,1,1,'Submitted',187000,null),
(7,1,3,1,'Submitted',108000,null),
(6,2,5,0,'Out for delivery',230000,null),
(5,1,22,0,'Packed',144000,null),
(4,2,29,2,'Awaiting retailer',230000,115000),
(3,1,35,0,'Confirmed',115000,null),
(2,2,360,-14,'Delivered',230000,null),
(1,1,550,-21,'Delivered',114000,null)
) v(n,shop,hours,delivery,status,total,revision)
join shops s on right(s.id::text,1)=v.shop::text;
select setval(pg_get_serial_sequence('orders','number'),1048);
insert into order_lines(order_id,product_id,sku,name,unit,pack_size,pack_item,quantity,price,proposed)
select o.id,p.id,p.sku,p.name,p.unit,p.pack_size,p.pack_item,v.qty,v.amount,v.proposed
from (values
 (1048,3,1,115000,null),(1048,1,2,36000,null),(1047,1,3,36000,null),(1046,3,2,115000,null),
 (1045,1,4,36000,null),(1044,3,2,115000,1),(1043,3,1,115000,null),(1042,3,2,115000,null),
 (1041,1,2,38000,null),(1041,7,1,38000,null)
) v(number,product,qty,amount,proposed) join orders o using(number) join products p on right(p.id::text,1)=v.product::text;
insert into invoices(id, distributor_id,order_id,number,amount,issued_on,due_on)
select ('80000000-0000-4000-8000-'||lpad((o.number-1040)::text,12,'0'))::uuid, o.distributor_id,o.id,
 'NW-'||o.number,o.total,(now() at time zone 'Asia/Kolkata')::date-25,(now() at time zone 'Asia/Kolkata')::date-5
from orders o where number in(1041,1042);
insert into payments(invoice_id,amount,paid_on,reference) values
('80000000-0000-4000-8000-000000000001',40000,(now() at time zone 'Asia/Kolkata')::date-4,'BANK-PILOT-01');

