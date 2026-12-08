-- Manual orders (Orders → + New order): the admin types the total and the
-- advance, as on Pause. place_order as in 20261116160000_random_order_ids,
-- plus:
--   discount_amount  a lower price for someone they know (from 0 up to the
--                    order); the total is subtotal + delivery − it, and
--                    revenue and the invoice follow it;
--   advance          any amount from 0 to the total, already paid by bKash.
--                    Typed by the admin, so it counts as checked
--                    (advance_verified_at); the whole total is "paid in full"
--                    — in revenue from the day it's placed — and the rider
--                    collects total − advance.

create or replace function public.place_order(payload jsonb)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  o        jsonb := payload -> 'order';
  item     jsonb;
  p        products%rowtype;
  lines    jsonb := '[]'::jsonb;
  subtotal numeric := 0;
  qty      int;
  fee      numeric := greatest(coalesce((o ->> 'delivery_fee')::numeric, 0), 0);
  advance  numeric := greatest(coalesce((o ->> 'advance_amount')::numeric, 0), 0);
  -- Typed by the admin: a lower price for someone they know.
  discount numeric := greatest(coalesce((o ->> 'discount_amount')::numeric, 0), 0);
  total    numeric;
  new_id   text;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;

  if jsonb_typeof(payload -> 'items') <> 'array' or jsonb_array_length(payload -> 'items') = 0 then
    raise exception 'EMPTY_CART';
  end if;

  for item in select * from jsonb_array_elements(payload -> 'items') loop
    qty := coalesce((item ->> 'qty')::int, 0);
    if qty <= 0 then
      raise exception 'INVALID_QTY:%', item ->> 'product_name';
    end if;
    select * into p from products where id::text = item ->> 'product_id';
    if not found then
      raise exception 'UNAVAILABLE:%', coalesce(item ->> 'product_name', 'A product');
    end if;
    if p.size_stock ? (item ->> 'size') and coalesce((p.size_stock ->> (item ->> 'size'))::int, 0) < qty then
      raise exception 'SOLD_OUT:%:%', p.name, item ->> 'size';
    end if;
    lines := lines || jsonb_build_object(
      'product_id', p.id, 'name', p.name, 'size', item ->> 'size',
      'quantity', qty, 'price', coalesce((item ->> 'price')::numeric, p.price)
    );
    subtotal := subtotal + qty * coalesce((item ->> 'price')::numeric, p.price);
  end loop;

  if discount > subtotal + fee then
    raise exception 'The discount can''t be more than the order (%).', subtotal + fee;
  end if;
  total := subtotal + fee - discount;
  advance := least(advance, total);

  new_id := public.new_order_id();

  insert into orders (
    order_id, full_name, email, mobile, address, district, area, notes, admin_notes,
    items, subtotal, delivery_charge, total, advance_amount, payment_method, payment_status,
    bkash_transaction_id, shipping_method, status, utm_source, utm_medium,
    discount_amount, advance_verified_at
  ) values (
    new_id,
    trim(o ->> 'customer_name'),
    nullif(trim(coalesce(o ->> 'customer_email', '')), ''),
    trim(o ->> 'customer_phone'),
    trim(o ->> 'customer_address'),
    trim(coalesce(o ->> 'customer_area', '')),
    null,
    o ->> 'customer_note',
    'Manual entry from the admin panel',
    lines,
    subtotal,
    fee,
    total,
    advance,
    case when advance >= total and advance > 0 then 'bkash_full' when advance > 0 then 'bkash_advance' else 'cod' end,
    case when advance >= total and advance > 0 then 'paid' when advance > 0 then 'advance_paid' else 'unpaid' end,
    o ->> 'advance_trx_id',
    case when (o ->> 'delivery_zone') = 'inside' then 'inside_dhaka' else 'outside_dhaka_advance' end,
    'confirmed',
    o ->> 'utm_source',
    o ->> 'utm_medium',
    discount,
    -- Typed by the admin, who has the payment in hand: already checked.
    case when advance > 0 then now() end
  );

  return new_id;
end;
$$;
