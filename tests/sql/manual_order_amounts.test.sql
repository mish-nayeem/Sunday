-- Manual orders with a typed discount and advance
-- (20261208140000_manual_order_amounts). Throwaway database; rolled back.
\set ON_ERROR_STOP on
begin;

insert into public.products (id, name, slug, category, price, description, sizes, size_stock, hidden)
values ('44444444-4444-4444-4444-444444444444', 'Manual Tee', 'manual-tee', 'shirts', 1000, 'x', '{M}', '{"M": 10}', false);

create function pg_temp.order_with(discount numeric, advance numeric) returns text language sql as $$
  select public.place_order(jsonb_build_object(
    'items', jsonb_build_array(jsonb_build_object('product_id', '44444444-4444-4444-4444-444444444444', 'product_name', 'Manual Tee', 'size', 'M', 'qty', 2, 'price', 1000)),
    'order', jsonb_build_object('customer_name', 'Rafi', 'customer_phone', '01711111111', 'customer_address', 'a',
      'customer_area', 'Sylhet', 'delivery_zone', 'outside', 'delivery_fee', 150,
      'discount_amount', discount, 'advance_amount', advance, 'advance_trx_id', 'BKA1B2C3D4')))
$$;

set request.jwt.claims = '{"email":"sundayclothin@gmail.com"}';
do $$
declare oid text; r record;
begin
  -- 2 × 1000 + 150 = 2150; 250 off for someone known, 500 paid.
  oid := pg_temp.order_with(250, 500);
  select * into r from orders where order_id = oid;
  if r.total <> 1900 or r.discount_amount <> 250 or r.advance_amount <> 500 or r.payment_method <> 'bkash_advance'
     or r.payment_status <> 'advance_paid' or r.advance_verified_at is null then
    raise exception 'typed: total % discount % advance % method % status % verified %', r.total, r.discount_amount, r.advance_amount, r.payment_method, r.payment_status, r.advance_verified_at;
  end if;
  raise notice 'ok: total 1900 (250 off), 500 paid and checked';

  -- The whole total paid: paid in full.
  oid := pg_temp.order_with(150, 2000);
  select * into r from orders where order_id = oid;
  if r.total <> 2000 or r.payment_method <> 'bkash_full' or r.payment_status <> 'paid' then raise exception 'paid in full: % % %', r.total, r.payment_method, r.payment_status; end if;
  raise notice 'ok: the whole total paid is paid in full';

  -- Nothing typed: as before.
  oid := pg_temp.order_with(0, 0);
  select * into r from orders where order_id = oid;
  if r.total <> 2150 or r.discount_amount <> 0 or r.payment_method <> 'cod' or r.advance_verified_at is not null then raise exception 'plain order changed'; end if;
  raise notice 'ok: nothing typed, the usual bill';

  begin
    perform pg_temp.order_with(3000, 0);
    raise exception 'a discount above the order went through';
  exception when others then
    if sqlerrm !~ 'can''t be more than the order' then raise; end if;
  end;
  raise notice 'ok: a discount above the order is refused';
end $$;

rollback;
