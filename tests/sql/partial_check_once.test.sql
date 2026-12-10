-- "Mark what came back" is raised only the first time the courier says
-- partly delivered, and not once a piece is marked back
-- (20261210130000_partial_check_once). Throwaway database; rolled back.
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
declare a text; b text;
begin
  -- Partial, pending approval: the check is raised.
  a := pg_temp.new_order();
  update orders set courier_status = 'partial_delivered_approval_pending' where order_id = a;
  if not (select partial_check from orders where order_id = a) then raise exception 'first partial: no check'; end if;
  -- ✕ on the piece that came back clears it…
  perform public.admin_reject_item(a, 1, false, 'size');
  if (select partial_check from orders where order_id = a) then raise exception '✕ kept the check'; end if;
  -- …and the shop approving the partial doesn't raise it again.
  update orders set courier_status = 'partial_delivered' where order_id = a;
  if (select partial_check from orders where order_id = a) then raise exception 'approved partial raised it again'; end if;
  raise notice 'ok: partial then approved partial: asked once';

  -- A piece already marked back before the courier says partial: not asked.
  b := pg_temp.new_order();
  update orders set status = 'shipped' where order_id = b;
  perform public.admin_reject_item(b, 0, false, 'look');
  update orders set courier_status = 'partial_delivered' where order_id = b;
  if (select partial_check from orders where order_id = b) then raise exception 'asked though a piece was already back'; end if;
  if (select status from orders where order_id = b) <> 'delivered' then raise exception 'partial not delivered: %', (select status from orders where order_id = b); end if;
  raise notice 'ok: a piece already back: not asked';
end $$;

rollback;
