-- Pieces coming back from a delivery go into stock only once received
-- (20261208120000_door_returns_come_back). Throwaway database; rolled back.
\set ON_ERROR_STOP on
begin;

set request.headers = '{"x-forwarded-for": "203.0.113.9"}';
insert into public.products (id, name, slug, category, price, description, sizes, size_stock, hidden)
values ('33333333-3333-3333-3333-333333333333', 'Back Tee', 'back-tee', 'shirts', 1000, 'x', '{M,L}', '{"M": 10, "L": 10}', false);

create function pg_temp.stock(sz text) returns int language sql as $$
  select (size_stock ->> sz)::int from products where id = '33333333-3333-3333-3333-333333333333'
$$;
-- A checkout order of 1 M and 1 L (takes its stock at once).
create function pg_temp.new_order() returns text language plpgsql as $$
declare r record;
begin
  select * into r from public.create_order('Back Buyer', null, '0171' || lpad((floor(random() * 9000000) + 1000000)::text, 7, '0'), 'House 1', 'Dhaka', null, null,
    '[{"product_id": "33333333-3333-3333-3333-333333333333", "size": "M", "quantity": 1},
      {"product_id": "33333333-3333-3333-3333-333333333333", "size": "L", "quantity": 1}]', 'cod');
  return r.order_id;
end $$;
create function pg_temp.line(oid text, n int) returns record language sql as $$
  select back_due, back_received_qty, back_damaged_qty, rejected_qty, reject_reason from order_lines where order_id = oid and line = n
$$;

set request.jwt.claims = '{"email":"sundayclothin@gmail.com"}';

do $$
declare oid text; r record; n int;
begin
  -- 1. ✕ on the L: coming back, not in stock yet; the reason is kept.
  oid := pg_temp.new_order();
  if pg_temp.stock('L') <> 9 then raise exception 'setup: L %', pg_temp.stock('L'); end if;
  perform public.update_order_status(oid, 'shipped');
  perform public.admin_reject_item(oid, 1, false, 'size');
  select back_due, rejected_qty, reject_reason into r from order_lines where order_id = oid and line = 1;
  if r.back_due <> 1 or r.rejected_qty <> 1 or r.reject_reason <> 'size' then raise exception '✕: %', row_to_json(r); end if;
  if pg_temp.stock('L') <> 9 then raise exception '✕ moved stock: %', pg_temp.stock('L'); end if;
  raise notice 'ok: ✕ — L coming back (size), not in stock yet';

  -- 2. Received in good shape: into stock.
  perform public.update_order_status(oid, 'delivered');
  n := public.admin_receive_back(oid, 1, 1, 0);
  if n <> 0 or pg_temp.stock('L') <> 10 then raise exception 'receive: % / %', n, pg_temp.stock('L'); end if;
  raise notice 'ok: received — L back in stock';

  -- 3. ↺ receive: out of stock again, coming back again; then received damaged.
  perform public.admin_undo_receive_back(oid, 1);
  if pg_temp.stock('L') <> 9 or (select back_due from order_lines where order_id = oid and line = 1) <> 1 then raise exception 'undo receive'; end if;
  perform public.admin_receive_back(oid, 1, 0, 1);
  if pg_temp.stock('L') <> 9 or (select back_damaged_qty from order_lines where order_id = oid and line = 1) <> 1 then raise exception 'damaged'; end if;
  raise notice 'ok: ↺ then damaged — never back in stock';

  -- 4. A received ✕ can't be undone until the receiving is.
  begin
    perform public.admin_reject_item(oid, 1, true);
    raise exception 'undo ✕ went through';
  exception when others then
    if sqlerrm !~ 'already received' then raise; end if;
  end;
  raise notice 'ok: ✕ undo refused while received';

  -- 5. A whole order returned: both pieces coming back, stock untouched;
  --    then cancelled: what's still coming back goes in.
  oid := pg_temp.new_order();
  perform public.update_order_status(oid, 'shipped');
  perform public.update_order_status(oid, 'returned');
  if pg_temp.stock('M') <> 8 then raise exception 'returned moved stock: %', pg_temp.stock('M'); end if;
  if (select sum(back_due) from order_lines where order_id = oid) <> 2 then raise exception 'returned not coming back'; end if;
  perform public.admin_receive_back(oid, 0, 1, 0);
  if pg_temp.stock('M') <> 9 then raise exception 'M receive'; end if;
  -- Reopening once something came back is refused.
  begin
    perform public.update_order_status(oid, 'shipped');
    raise exception 'reopen went through';
  exception when others then
    if sqlerrm !~ 'already received' then raise; end if;
  end;
  perform public.update_order_status(oid, 'cancelled');
  if pg_temp.stock('L') <> 9 then raise exception 'cancel after return: L %', pg_temp.stock('L'); end if;
  raise notice 'ok: returned → coming back; cancelled → the rest into stock';

  -- 6. Returned by mistake, back to shipped: it holds its pieces again.
  oid := pg_temp.new_order();
  perform public.update_order_status(oid, 'returned');
  perform public.update_order_status(oid, 'shipped');
  if (select sum(back_due) from order_lines where order_id = oid) <> 0 or not (select stock_taken from orders where order_id = oid) then
    raise exception 'reopen did not hold the pieces';
  end if;
  if pg_temp.stock('M') <> 8 then raise exception 'reopen moved stock: %', pg_temp.stock('M'); end if;
  raise notice 'ok: returned → shipped holds the pieces again, stock untouched';
end $$;

-- 7. The courier: partly delivered → delivered + check; Return → returned.
do $$
declare a text; b text; c text;
begin
  a := pg_temp.new_order(); b := pg_temp.new_order(); c := pg_temp.new_order();
  update orders set courier_status = 'partial_delivered' where order_id = a;
  if (select status from orders where order_id = a) <> 'delivered' or not (select partial_check from orders where order_id = a) then
    raise exception 'partial: % %', (select status from orders where order_id = a), (select partial_check from orders where order_id = a);
  end if;
  update orders set courier_status = 'Return' where order_id = b;
  if (select status from orders where order_id = b) <> 'returned' or (select sum(back_due) from order_lines where order_id = b) <> 2 then
    raise exception 'courier return';
  end if;
  update orders set courier_status = 'Pickup Cancelled' where order_id = c;
  if (select status from orders where order_id = c) <> 'pending' then raise exception 'pickup cancelled moved it'; end if;
  -- ✕ clears the partial check; so does "nothing came back".
  perform public.admin_reject_item(a, 0, false, 'look');
  if (select partial_check from orders where order_id = a) then raise exception '✕ kept partial_check'; end if;
  raise notice 'ok: courier partial / Return / pickup cancelled';
end $$;

-- 8. Deleting a test order: its coming-back piece goes back into stock too.
do $$
declare oid text; r jsonb; before int;
begin
  oid := pg_temp.new_order();
  perform public.update_order_status(oid, 'shipped');
  perform public.admin_reject_item(oid, 1, false, 'mind');
  before := pg_temp.stock('L');
  insert into admin_action_codes (action, code_hash, expires_at)
  values ('delete_orders', encode(extensions.digest('123456', 'sha256'), 'hex'), now() + interval '10 minutes');
  r := public.admin_delete_orders(array[oid], '123456');
  if (r ->> 'deleted')::int <> 1 then raise exception 'not deleted: %', r; end if;
  -- The M (still on the order) and the L (coming back) both go back.
  if pg_temp.stock('L') <> before + 1 then raise exception 'coming-back L lost on delete: % → %', before, pg_temp.stock('L'); end if;
  raise notice 'ok: deleting a test order puts its coming-back piece into stock';
end $$;

-- 9. Only the admin.
reset request.jwt.claims;
do $$
begin
  perform public.admin_receive_back((select order_id from orders limit 1), 0, 1, 0);
  raise exception 'a visitor received a piece';
exception when others then
  if sqlerrm !~ 'NOT_ALLOWED' then raise; end if;
  raise notice 'ok: only the admin';
end $$;

rollback;
