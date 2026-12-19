create function next_delivery(route uuid, zone text, at_time timestamptz) returns date
language sql stable set search_path=public,pg_temp as $$
  select min(local_day::date)
  from routes r cross join lateral generate_series(
    date_trunc('day',at_time at time zone zone), date_trunc('day',at_time at time zone zone)+interval '7 days', interval '1 day'
  ) local_day
  where r.id=route and extract(dow from local_day)::int=any(r.days)
    and local_day + (r.cutoff - time '00:00') > at_time at time zone zone
$$;

create function catalog() returns table(product_id uuid, price integer, regular integer)
language sql stable set search_path=public,pg_temp as $$
  select p.product_id, coalesce(o.amount,p.amount), p.amount from prices p
  left join lateral (
    select amount from offers where list_id=p.list_id and product_id=p.product_id
      and starts_at<=now() and ends_at>now()
    order by starts_at desc limit 1
  ) o on true where p.list_id=current_list()
$$;

create function app_state() returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
declare m members := member_context(); d distributors; s shops;
begin
  if m.user_id is null then raise exception 'Sign in with an approved account'; end if;
  select * into d from distributors where id=m.distributor_id;
  select * into s from shops where id=m.shop_id;
  return jsonb_build_object(
    'member',to_jsonb(m), 'distributor',to_jsonb(d),
    'today',(now() at time zone d.time_zone)::date,
    'delivery',next_delivery(s.route_id,d.time_zone,now()),
    'shops',coalesce((select jsonb_agg(x order by x.name) from shops x),'[]'),
    'routes',coalesce((select jsonb_agg(x order by x.name) from routes x),'[]'),
    'lists',coalesce((select jsonb_agg(x order by x.is_default desc,x.name) from price_lists x),'[]'),
    'products',coalesce((select jsonb_agg(x order by x.featured desc,x.name) from (
      select p.*,c.price,c.regular from products p left join catalog() c on c.product_id=p.id
    ) x),'[]'),
    'prices',case when m.role='staff' then coalesce((select jsonb_agg(x) from prices x),'[]') else '[]'::jsonb end,
    'offers',case when m.role='staff' then coalesce((select jsonb_agg(x order by x.starts_at desc) from offers x),'[]') else '[]'::jsonb end,
    'orders',coalesce((select jsonb_agg(to_jsonb(o)||jsonb_build_object(
      'lines',(select jsonb_agg(l order by l.name) from order_lines l where l.order_id=o.id)
    ) order by o.created_at desc,o.number desc) from orders o),'[]'),
    'invoices',coalesce((select jsonb_agg(to_jsonb(i)||jsonb_build_object(
      'shop_id',o.shop_id, 'order_number',o.number,
      'paid',coalesce((select sum(amount) from payments where invoice_id=i.id),0),
      'payments',coalesce((select jsonb_agg(p order by p.paid_on desc) from payments p where p.invoice_id=i.id),'[]')
    ) order by i.due_on) from invoices i join orders o on o.id=i.order_id),'[]')
  );
end $$;

create function checkout(input jsonb) returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $$
declare m members := member_context(); s shops; d distributors; o orders; result jsonb; amount bigint;
declare k uuid := (input->>'key')::uuid; proposed_day date; count_items integer;
begin
  if m.role is distinct from 'retailer' then raise exception 'Retailer access required'; end if;
  if k is null then raise exception 'Checkout key required'; end if;
  select * into d from distributors where id=m.distributor_id for update;
  select * into s from shops where id=m.shop_id and approved;
  if not found then raise exception 'Shop is no longer approved'; end if;
  select * into o from orders where shop_id=s.id and checkout_key=k;
  if found then return jsonb_build_object('kind','placed','number',o.number,'id',o.id); end if;
  count_items := jsonb_array_length(input->'items');
  if count_items is null or count_items not between 1 and 200 then raise exception 'Select 1 to 200 products'; end if;
  if (select count(distinct item->>'id') from jsonb_array_elements(input->'items') item) <> count_items
    then raise exception 'Duplicate or missing product'; end if;
  if exists(select 1 from jsonb_array_elements(input->'items') item
    where coalesce(item->>'quantity','') !~ '^[1-9][0-9]{0,2}$') then
    raise exception 'Enter a whole quantity from 1 to 999 per product';
  end if;
  proposed_day := next_delivery(s.route_id,d.time_zone,clock_timestamp());
  with quoted as (
    select item, p.id, p.available, p.unit, p.pack_size, p.pack_item, c.price
    from jsonb_array_elements(input->'items') item
    left join products p on p.id=(item->>'id')::uuid and p.distributor_id=d.id
    left join catalog() c on c.product_id=p.id
  )
  select coalesce(sum(price::bigint*(item->>'quantity')::integer) filter(where available),0),
    jsonb_agg(jsonb_build_object('id',item->>'id','price',price,'available',coalesce(available,false) and price is not null,
      'unit',unit,'pack_size',pack_size,'pack_item',pack_item,'changed',(
        price is distinct from (item->>'price')::integer or unit is distinct from item->>'unit'
        or pack_size is distinct from (item->>'pack_size')::integer or pack_item is distinct from item->>'pack_item'
      )))
  into amount,result from quoted;
  if exists(select 1 from jsonb_array_elements(result) item where
    not (item->>'available')::boolean or (item->>'changed')::boolean)
    or proposed_day is distinct from (input->>'delivery')::date
  then return jsonb_build_object('kind','review','items',result,'total',amount,'delivery',proposed_day); end if;
  if amount<d.minimum then raise exception 'Cart total is below the minimum order value'; end if;
  insert into orders(distributor_id,shop_id,route_id,checkout_key,delivery_day,total)
    values(d.id,s.id,s.route_id,k,proposed_day,amount) returning * into o;
  insert into order_lines(order_id,product_id,sku,name,unit,pack_size,pack_item,quantity,price)
    select o.id,p.id,p.sku,p.name,p.unit,p.pack_size,p.pack_item,(item->>'quantity')::int,c.price
    from jsonb_array_elements(input->'items') item join products p on p.id=(item->>'id')::uuid
    join catalog() c on c.product_id=p.id;
  return jsonb_build_object('kind','placed','number',o.number,'id',o.id);
end $$;

create function app_mutate(operation text, data jsonb) returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $$
declare m members := member_context(); d distributors; o orders; inv invoices; id_value uuid;
declare p products; list uuid; r jsonb; new_status text; target uuid := (data->>'id')::uuid;
declare starts timestamptz; ends timestamptz; paid bigint; revised bigint; amount_value bigint;
begin
  if m.user_id is null then raise exception 'Approved account required'; end if;
  select * into d from distributors where id=m.distributor_id for update;
  if operation='decision' then
    if m.role<>'retailer' or data->>'decision' is null or data->>'decision' not in ('accept','decline') then
      raise exception 'Invalid retailer decision';
    end if;
    update orders set status=case when data->>'decision'='accept' then 'Confirmed' else 'Declined' end,
      revision_decision=case when data->>'decision'='accept' then 'accepted' else 'declined' end
    where id=target and shop_id=m.shop_id and status='Awaiting retailer' returning id into id_value;
    if not found then raise exception 'Order is not awaiting your approval'; end if;
    return jsonb_build_object('id',id_value);
  end if;
  if m.role<>'staff' then raise exception 'Staff access required'; end if;
  case operation
  when 'settings' then
    if not exists(select 1 from pg_timezone_names where name=data->>'time_zone') then raise exception 'Unknown time zone'; end if;
    update distributors set minimum=(data->>'minimum')::int,time_zone=data->>'time_zone'
      where id=d.id returning id into id_value;
  when 'route' then
    if target is not null and not exists(select 1 from routes where id=target and distributor_id=d.id)
      then raise exception 'Route not found'; end if;
    insert into routes(id,distributor_id,name,cutoff,days) values(
      coalesce(target,gen_random_uuid()),d.id,trim(data->>'name'),(data->>'cutoff')::time,
      array(select distinct value::int from jsonb_array_elements_text(data->'days')))
    on conflict(id) do update set name=excluded.name,cutoff=excluded.cutoff,days=excluded.days
    returning id into id_value;
  when 'shop' then
    if target is not null and not exists(select 1 from shops where id=target and distributor_id=d.id)
      then raise exception 'Shop not found'; end if;
    insert into shops(id,distributor_id,name,address,phone,terms,approved,route_id,price_list_id)
    values(coalesce(target,gen_random_uuid()), d.id,trim(data->>'name'),trim(data->>'address'),nullif(data->>'phone',''),
      (data->>'terms')::int,(data->>'approved')::boolean,nullif(data->>'route_id','')::uuid,nullif(data->>'price_list_id','')::uuid)
    on conflict(id) do update set name=excluded.name,address=excluded.address,phone=excluded.phone,terms=excluded.terms,
      approved=excluded.approved,route_id=excluded.route_id,price_list_id=excluded.price_list_id returning id into id_value;
  when 'list' then
    insert into price_lists(distributor_id,name) values(d.id,trim(data->>'name')) returning id into id_value;
    insert into prices(distributor_id,list_id,product_id,amount)
      select d.id,id_value,p.product_id,p.amount from prices p
      join price_lists pl on p.list_id=pl.id where pl.distributor_id=d.id and pl.is_default;
  when 'price' then
    insert into prices(distributor_id,list_id,product_id,amount)
      values(d.id,(data->>'list_id')::uuid,(data->>'product_id')::uuid,(data->>'amount')::int)
    on conflict(list_id,product_id) do update set amount=excluded.amount returning list_id into id_value;
  when 'products' then
    if jsonb_array_length(data->'rows') not between 1 and 300 then raise exception 'Import 1 to 300 rows'; end if;
    select id into strict list from price_lists where distributor_id=d.id and is_default;
    for r in select value from jsonb_array_elements(data->'rows') loop
      if nullif(r->>'id','') is not null then
        update products set sku=upper(trim(r->>'sku')),name=trim(r->>'name'),category=trim(r->>'category'),
          unit=trim(r->>'unit'),pack_size=(r->>'pack_size')::int,pack_item=trim(r->>'pack_item'),
          available=(r->>'available')::boolean,featured=(r->>'featured')::boolean,is_new=(r->>'is_new')::boolean
        where id=(r->>'id')::uuid and distributor_id=d.id returning * into p;
        if not found then raise exception 'Product not found'; end if;
      else
        insert into products(distributor_id,sku,name,category,unit,pack_size,pack_item,available,featured,is_new)
        values(d.id,upper(trim(r->>'sku')),trim(r->>'name'),trim(r->>'category'),trim(r->>'unit'),(r->>'pack_size')::int,
          trim(r->>'pack_item'),(r->>'available')::boolean,(r->>'featured')::boolean,(r->>'is_new')::boolean)
        on conflict(distributor_id,sku) do update set name=excluded.name,category=excluded.category,
          unit=excluded.unit,pack_size=excluded.pack_size,pack_item=excluded.pack_item,available=excluded.available,
          featured=excluded.featured,is_new=excluded.is_new returning * into p;
      end if;
      insert into prices(distributor_id,list_id,product_id,amount)
        select d.id,pl.id,p.id,(r->>'amount')::int from price_lists pl where distributor_id=d.id
      on conflict(list_id,product_id) do nothing;
      update prices set amount=(r->>'amount')::int where list_id=list and product_id=p.id;
      id_value := p.id;
    end loop;
  when 'offer' then
    list := (data->>'list_id')::uuid;
    starts := (data->>'starts_at')::timestamp at time zone d.time_zone;
    ends := (data->>'ends_at')::timestamp at time zone d.time_zone;
    if not exists(select 1 from prices where distributor_id=d.id and list_id=list and product_id=(data->>'product_id')::uuid)
      then raise exception 'Set a list price for this product first'; end if;
    if target is not null and not exists(select 1 from offers where id=target and distributor_id=d.id)
      then raise exception 'Offer not found'; end if;
    if ends<=starts then raise exception 'Offer must end after it starts'; end if;
    if exists(select 1 from offers f where f.list_id=list and f.product_id=(data->>'product_id')::uuid
      and f.id is distinct from target and f.starts_at<ends and f.ends_at>starts)
    then raise exception 'Offer overlaps another promotion for this product and price list'; end if;
    insert into offers(id,distributor_id,list_id,product_id,amount,starts_at,ends_at)
      values(coalesce(target,gen_random_uuid()),d.id,list,(data->>'product_id')::uuid,(data->>'amount')::int,starts,ends)
    on conflict(id) do update set list_id=excluded.list_id,product_id=excluded.product_id,amount=excluded.amount,
      starts_at=excluded.starts_at,ends_at=excluded.ends_at returning id into id_value;
  when 'schedule' then
    select * into o from orders where id=target and distributor_id=d.id for update;
    if not found or o.status not in ('Submitted','Awaiting retailer','Confirmed','Packed') then
      raise exception 'This order is not open for scheduling';
    end if;
    if (data->>'delivery_day')::date is null or (data->>'delivery_day')::date<(now() at time zone d.time_zone)::date then
      raise exception 'Select today or a future delivery date';
    end if;
    update orders set delivery_day=(data->>'delivery_day')::date where id=o.id returning id into id_value;
  when 'transition','revision' then
    select * into o from orders where id=target and distributor_id=d.id for update;
    if not found then raise exception 'Order not found'; end if;
    if operation='revision' then
      if o.status<>'Submitted' then raise exception 'Only submitted orders can be revised'; end if;
      if jsonb_typeof(data->'quantities') is distinct from 'object' or
        exists(select 1 from order_lines l where order_id=o.id and
          (coalesce(data->'quantities'->>l.product_id::text,'') !~ '^[0-9]{1,3}$' or
          (data->'quantities'->>l.product_id::text)::int > l.quantity))
      then raise exception 'Enter quantities between zero and the original quantities'; end if;
      update order_lines set proposed=(data->'quantities'->>product_id::text)::int where order_id=o.id;
      if not exists(select 1 from order_lines where order_id=o.id and proposed<quantity)
        or not exists(select 1 from order_lines where order_id=o.id and proposed>0)
      then raise exception 'Reduce at least one line and keep at least one unit'; end if;
      select sum(proposed::bigint*price) into revised from order_lines where order_id=o.id;
      update orders set status='Awaiting retailer',revision_total=revised where id=o.id returning id into id_value;
    else
      new_status := data->>'status';
      if not coalesce((o.status='Submitted' and new_status in ('Confirmed','Declined'))
        or (o.status='Confirmed' and new_status='Packed')
        or (o.status='Packed' and new_status='Out for delivery')
        or (o.status='Out for delivery' and new_status='Delivered'),false)
      then raise exception 'This status change is not allowed'; end if;
      update orders set status=new_status where id=o.id returning id into id_value;
    end if;
  when 'invoice' then
    select * into o from orders where id=(data->>'order_id')::uuid and distributor_id=d.id
      and status in ('Confirmed','Packed','Out for delivery','Delivered');
    if not found then raise exception 'Select an approved order'; end if;
    insert into invoices(distributor_id,order_id,number,amount,issued_on,due_on)
      values(d.id,o.id,trim(data->>'number'),(data->>'amount')::bigint,
        (data->>'issued_on')::date,(data->>'due_on')::date) returning id into id_value;
  when 'payment' then
    select * into inv from invoices where id=(data->>'invoice_id')::uuid and distributor_id=d.id for update;
    if not found then raise exception 'Invoice not found'; end if;
    select coalesce(sum(amount),0) into paid from payments where invoice_id=inv.id;
    amount_value := (data->>'amount')::bigint;
    if amount_value is null or amount_value<=0 or amount_value>inv.amount-paid
      then raise exception 'Payment must be positive and cannot exceed the outstanding balance'; end if;
    if (data->>'paid_on')::date<inv.issued_on or (data->>'paid_on')::date>(now() at time zone d.time_zone)::date
      then raise exception 'Payment date must be between the issue date and today'; end if;
    insert into payments(invoice_id,amount,paid_on,reference)
      values(inv.id,amount_value,(data->>'paid_on')::date,trim(data->>'reference')) returning id into id_value;
  else raise exception 'Unrecognized operation';
  end case;
  return jsonb_build_object('id',id_value);
end $$;

revoke execute on function member_context(), current_list(), next_delivery(uuid,text,timestamptz), catalog(),
  app_state(), checkout(jsonb), app_mutate(text,jsonb) from public, anon;
grant execute on function member_context(), current_list(), next_delivery(uuid,text,timestamptz), catalog(),
  app_state(), checkout(jsonb), app_mutate(text,jsonb) to authenticated;

