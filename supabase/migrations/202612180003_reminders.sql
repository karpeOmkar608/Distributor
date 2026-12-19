create function reminder_candidates() returns table(invoice_id uuid) language sql security definer
set search_path=public,pg_temp as $$
  select i.id from invoices i join distributors d on d.id=i.distributor_id
  where i.due_on<(now() at time zone d.time_zone)::date
  and i.amount>coalesce((select sum(amount) from payments p where p.invoice_id=i.id),0)
$$;

create function reminder_claim(invoice uuid, dry boolean) returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $$
declare i invoices; d distributors; s shops; day date; balance bigint;
begin
  select * into i from invoices where id=invoice for update;
  if not found then return null; end if;
  select * into d from distributors where id=i.distributor_id;
  select shops.* into s from shops join orders on orders.shop_id=shops.id where orders.id=i.order_id;
  day := (now() at time zone d.time_zone)::date;
  select i.amount-coalesce(sum(amount),0) into balance from payments where invoice_id=i.id;
  if balance<=0 or i.due_on>=day or not s.approved then return null; end if;
  insert into reminder_attempts(invoice_id,reminder_day,dry_run,state)
    values(i.id,day,dry,case when dry then 'dry-run' else 'claimed' end)
  on conflict(invoice_id,reminder_day,dry_run) do update set state='claimed',updated_at=now(),detail=null
    where not dry and (reminder_attempts.state='failed' or
      (reminder_attempts.state='claimed' and reminder_attempts.updated_at < now()-interval '5 minutes'));
  if not found then return null; end if;
  return jsonb_build_object('key',i.id::text||'/'||day::text,'day',day,'balance',balance,
    'number',i.number,'phone',s.phone,'distributor',d.name);
end $$;

create function reminder_balance(invoice uuid) returns bigint language sql security definer set search_path=public,pg_temp as $$
  select i.amount-coalesce((select sum(amount) from payments where invoice_id=i.id),0)
  from invoices i join distributors d on d.id=i.distributor_id join orders o on o.id=i.order_id join shops s on s.id=o.shop_id
  where i.id=invoice and i.due_on<(now() at time zone d.time_zone)::date and s.approved
$$;

create function reminder_finish(invoice uuid, day date, ok boolean, note text) returns void
language sql security definer set search_path=public,pg_temp as $$
  update reminder_attempts set state=case when ok then 'sent' else 'failed' end,detail=left(note,300),updated_at=now()
  where invoice_id=invoice and reminder_day=day and not dry_run and state='claimed'
$$;

revoke execute on function reminder_candidates(),reminder_claim(uuid,boolean),reminder_balance(uuid),
  reminder_finish(uuid,date,boolean,text) from public,anon,authenticated;
grant execute on function reminder_candidates(),reminder_claim(uuid,boolean),reminder_balance(uuid),
  reminder_finish(uuid,date,boolean,text) to service_role;

