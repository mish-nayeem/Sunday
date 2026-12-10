-- The stock log (20261208150000_stock_moves), Entry / Exit
-- (20261208160000_entry_exit) and Cash in / out (20261208170000_cash_in_out).
-- Throwaway database; rolled back.
\set ON_ERROR_STOP on
begin;

set request.headers = '{"x-forwarded-for": "203.0.113.11"}';
set request.jwt.claims = '{"email":"sundayclothin@gmail.com"}';

-- 1. The stock log.
do $$
declare r record; oid text;
begin
  insert into products (id, name, slug, category, price, description, sizes, size_stock, hidden)
  values ('55555555-5555-5555-5555-555555555555', 'Log Tee', 'log-tee', 'shirts', 1000, 'x', '{M,L}', '{"M": 5, "L": 2}', false);
  if (select count(*) from stock_moves where product_id = '55555555-5555-5555-5555-555555555555' and reason = 'new') <> 2 then raise exception 'new not logged'; end if;

  update products set size_stock = '{"M": 7, "L": 2}' where id = '55555555-5555-5555-5555-555555555555';
  if not exists (select 1 from stock_moves where product_id = '55555555-5555-5555-5555-555555555555' and reason = 'edit' and size = 'M' and delta = 2 and by_email = 'sundayclothin@gmail.com') then
    raise exception 'edit not logged: %', (select json_agg(s) from stock_moves s where product_id = '55555555-5555-5555-5555-555555555555');
  end if;

  select * into r from public.create_order('Log Buyer', null, '01711112222', 'House 1', 'Dhaka', null, null,
    '[{"product_id": "55555555-5555-5555-5555-555555555555", "size": "M", "quantity": 2}]', 'cod');
  oid := r.order_id;
  if not exists (select 1 from stock_moves where product_id = '55555555-5555-5555-5555-555555555555' and reason = 'sold' and delta = -2) then raise exception 'sale not logged'; end if;
  perform public.update_order_status(oid, 'cancelled');
  if not exists (select 1 from stock_moves where product_id = '55555555-5555-5555-5555-555555555555' and reason = 'status' and delta = 2) then raise exception 'cancel not logged'; end if;
  raise notice 'ok: stock log — new, edit (by the admin), sold, cancelled';
end $$;

-- 2. Entry / Exit: exit once, entry with why, exchange, stock untouched.
do $$
declare r record; oid text; n int; stock_before jsonb;
begin
  select * into r from public.create_order('Exit Buyer', null, '01711113333', 'House 1', 'Dhaka', null, null,
    '[{"product_id": "55555555-5555-5555-5555-555555555555", "size": "M", "quantity": 1},
      {"product_id": "55555555-5555-5555-5555-555555555555", "size": "L", "quantity": 1}]', 'cod');
  oid := r.order_id;
  stock_before := (select size_stock from products where id = '55555555-5555-5555-5555-555555555555');
  n := public.admin_mark_exit(oid);
  if n <> 2 or public.admin_mark_exit(oid) <> 0 then raise exception 'exit: %', n; end if;
  if (select sum(qty * price) from manual_moves where order_id = oid and direction = 'exit') <> 2000 then raise exception 'exit value'; end if;
  perform public.admin_mark_entry(oid, 1, 1, 'partial');
  if not exists (select 1 from manual_moves where order_id = oid and order_line = 1 and direction = 'entry' and reason = 'partial' and size = 'L') then raise exception 'entry'; end if;
  if (select size_stock from products where id = '55555555-5555-5555-5555-555555555555') <> stock_before then raise exception 'Entry / Exit moved stock'; end if;
  raise notice 'ok: exit once (2 pcs, 2000), entry with why, stock untouched';

  -- The M exchanged to L: the new L goes out once, the old M comes back as M.
  update orders set items = jsonb_set(jsonb_set(items, '{0,size}', '"L"'), '{0,exchanged_from}', '"M"') where order_id = oid;
  if public.admin_mark_exit(oid) <> 1 or public.admin_mark_exit(oid) <> 0 then raise exception 'exchange exit'; end if;
  perform public.admin_mark_entry(oid, 0, 1, 'exchange');
  if (select size from manual_moves where order_id = oid and order_line = 0 and direction = 'entry') <> 'M' then raise exception 'old piece not M'; end if;
  raise notice 'ok: exchange — new piece out once, old M back as M';

  begin
    perform public.admin_mark_entry(oid, 1, 1, 'return');
    raise exception 'more back than ordered went through';
  exception when others then
    if sqlerrm !~ 'Only 1' then raise; end if;
  end;
  raise notice 'ok: no more back than on the order';
end $$;

-- 3. Cash in / out.
do $$
declare a bigint; oid text := (select order_id from orders limit 1);
begin
  a := public.admin_add_cash('in', 3000, 'Steadfast payout', array[oid, oid]);
  if (select cardinality(order_ids) from cash_moves where id = a) <> 1 or (select amount from cash_moves where id = a) <> 3000 then raise exception 'cash in'; end if;
  perform public.admin_add_cash('out', 5000, 'Salary', '{}', (now() at time zone 'Asia/Dhaka')::date - 2);
  -- Money out for an order (an exchange's delivery charge the shop paid).
  a := public.admin_add_cash('out', 80, 'Exchange delivery', array[oid]);
  if (select order_ids from cash_moves where id = a) <> array[oid] then raise exception 'money out lost its order'; end if;
  begin
    perform public.admin_add_cash('in', 10, 'x', array['SND-NOPE']);
    raise exception 'a missing order went through';
  exception when others then
    if sqlerrm !~ 'no longer exists' then raise; end if;
  end;
  raise notice 'ok: cash in with its order once, cash out on an earlier day and for an order, a missing order refused';
end $$;

-- 4. Visitors read none of it.
reset request.jwt.claims;
set local role anon;
do $$
begin
  begin perform 1 from public.stock_moves limit 1; raise exception 'anon read stock_moves'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.manual_moves limit 1; raise exception 'anon read manual_moves'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.cash_moves limit 1; raise exception 'anon read cash_moves'; exception when insufficient_privilege then null; end;
  raise notice 'ok: visitors cannot read the logs';
end $$;
reset role;

rollback;
