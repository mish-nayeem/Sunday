-- The admin checks the customer's return / exchange reason
-- (20261208180000_verify_return_reason). Rolled back.
\set ON_ERROR_STOP 1
begin;

insert into orders (order_id, full_name, mobile, address, district, status, subtotal, total)
values ('RR1', 'x', '01711111111', 'a', 'Dhaka', 'delivered', 1000, 1080);
insert into order_returns (order_id, reason, kind, source) values
  ('RR1', 'Wrong size received', 'exchange', 'customer'),
  ('RR1', 'Faulty or damaged product received', 'refund', 'customer'),
  ('RR1', 'Wrong item received', 'exchange', 'customer');
update order_returns set status = 'resolved' where reason = 'Wrong item received';

create function pg_temp.refuses(label text, q text, pattern text) returns void language plpgsql as $$
declare ok boolean := false;
begin
  begin execute q; ok := true;
  exception when others then
    if sqlerrm !~ pattern then raise exception '% — expected %, got: %', label, pattern, sqlerrm; end if;
  end;
  if ok then raise exception '% — went through', label; end if;
  raise notice 'ok: %', label;
end $$;

select pg_temp.refuses('not the admin',
  format('select public.admin_set_return_reason(%s, null)', (select id from order_returns where kind = 'exchange' and status = 'open')), 'NOT_ALLOWED');

set request.jwt.claims = '{"email":"sundayclothin@gmail.com"}';
do $$
declare ex bigint := (select id from order_returns where kind = 'exchange' and status = 'open'); rf bigint := (select id from order_returns where kind = 'refund'); r record;
begin
  -- Changed: the request's reason is the admin's now; the customer's is kept.
  perform public.admin_set_return_reason(ex, 'Wrong size ordered');
  select reason, customer_reason, reason_checked_at into r from order_returns where id = ex;
  if r.reason <> 'Wrong size ordered' or r.customer_reason <> 'Wrong size received' or r.reason_checked_at is null then
    raise exception 'change not saved: % / % / %', r.reason, r.customer_reason, r.reason_checked_at;
  end if;
  -- Changed again: the customer's first pick is still what's kept.
  perform public.admin_set_return_reason(ex, 'Wrong item received');
  if (select customer_reason from order_returns where id = ex) <> 'Wrong size received' then raise exception 'customer reason lost'; end if;
  raise notice 'ok: the admin''s reason replaces it, the customer''s is kept';

  -- Valid as it is: only marked checked.
  perform public.admin_set_return_reason(rf, null);
  select reason, customer_reason, reason_checked_at into r from order_returns where id = rf;
  if r.reason <> 'Faulty or damaged product received' or r.customer_reason is not null or r.reason_checked_at is null then raise exception 'keep went wrong'; end if;
  raise notice 'ok: ✓ Valid only marks it checked';
end $$;

select pg_temp.refuses('a refund for a size ordered wrong',
  format('select public.admin_set_return_reason(%s, %L)', (select id from order_returns where kind = 'refund'), 'Wrong size ordered'), 'never refunded');
select pg_temp.refuses('a made-up reason',
  format('select public.admin_set_return_reason(%s, %L)', (select id from order_returns where kind = 'exchange' and status = 'open'), 'Just because'), 'BAD_REASON');
select pg_temp.refuses('a settled request',
  format('select public.admin_set_return_reason(%s, %L)', (select id from order_returns where status = 'resolved'), 'Wrong size ordered'), 'already resolved');

rollback;
