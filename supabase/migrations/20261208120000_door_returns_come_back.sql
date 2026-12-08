-- Pieces that come back from a delivery go into stock only once they're in
-- hand, as on Pause (two steps), and the courier's "partly delivered" and
-- "returned" move the order.
--
-- Until now ✕ on an item (handed back to the rider at the door) and setting
-- an order to "returned" put the pieces back into stock at once. The parcel
-- is still with the courier for days, so the size showed in stock and could
-- be sold twice, and a damaged piece went back on sale too. Now:
--   1. ✕ or "returned": the pieces are coming back — no longer sold, not in
--      stock yet. Each line of orders.items counts them in back_due.
--   2. When the parcel is in hand, the admin receives each piece: good ones
--      go into stock (admin_receive_back), damaged ones don't (they count in
--      back_damaged_qty and show in Products → Damaged).
--      admin_undo_receive_back reverses it.
-- Only pieces that had left the shelf come back: an older or manual order
-- whose stock isn't taken yet (orders.stock_taken) has nothing to receive.
-- Lines marked before this were already put back in stock: their back_due
-- is 0, so nothing moves twice.
--
-- Also:
--   * ✕ asks why (items[n].reject_reason: size, look, quality, mind, other);
--   * orders.partial_check: the courier said "partly delivered" — the admin
--     still has to say which pieces came back (✕) or that none did;
--   * the courier's "Return" / "Paid Return" / Steadfast "cancelled" (not a
--     pickup cancelled) makes an order returned, its pieces coming back; a
--     partial delivery makes it delivered, with partial_check on.

alter table public.orders add column if not exists partial_check boolean not null default false;

-- As in 20261107180000_item_handed_back, with the new counts (added at the
-- end, as a view's columns can only be).
create or replace view public.order_lines
with (security_invoker = true)
as
select
  o.order_id,
  (x.n - 1)::int                                                  as line,
  coalesce(x.item ->> 'product_id', x.item ->> 'productId')       as product_id,
  coalesce(x.item ->> 'product_name', x.item ->> 'name', '')      as product_name,
  coalesce(x.item ->> 'size', '')                                 as size,
  coalesce((x.item ->> 'quantity')::int, (x.item ->> 'qty')::int, 0) as qty,
  coalesce((x.item ->> 'price')::numeric, 0)                      as price,
  coalesce((x.item ->> 'returned_qty')::int, 0)                   as returned_qty,
  coalesce((x.item ->> 'rejected_qty')::int, 0)                   as rejected_qty,
  coalesce((x.item ->> 'back_due')::int, 0)                       as back_due,
  coalesce((x.item ->> 'back_from_return')::int, 0)               as back_from_return,
  coalesce((x.item ->> 'back_received_qty')::int, 0)              as back_received_qty,
  coalesce((x.item ->> 'back_damaged_qty')::int, 0)               as back_damaged_qty,
  x.item ->> 'reject_reason'                                      as reject_reason
from orders o
cross join lateral jsonb_array_elements(
  case when jsonb_typeof(o.items) = 'array' then o.items else '[]'::jsonb end
) with ordinality as x(item, n);

revoke all on public.order_lines from public, anon, authenticated;

-- One line's fields, merged into orders.items[p_line].
create or replace function public.order_line_patch(p_order_id text, p_line int, p_patch jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  update orders
     set items = jsonb_set(items, array[p_line::text], (items -> p_line) || p_patch)
   where order_id = p_order_id
$$;
revoke all on function public.order_line_patch(text, int, jsonb) from public, anon, authenticated;

-- ✕ / ↺ on one line, now with why, and without moving stock: the piece is
-- coming back (if it had left the shelf). p_line = its place in orders.items.
drop function if exists public.admin_reject_item(text, int, boolean);
create or replace function public.admin_reject_item(p_order_id text, p_line int, p_undo boolean default false, p_reason text default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  o   orders%rowtype;
  l   record;
  q   int;
  dec int;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if not coalesce(p_undo, false) and p_reason is not null and p_reason not in ('size', 'look', 'quality', 'mind', 'other') then
    raise exception 'BAD_REASON:%', p_reason;
  end if;

  select * into o from orders where order_id = p_order_id for update;
  if not found then
    raise exception 'That order no longer exists.';
  end if;
  if o.status in ('cancelled', 'returned') then
    raise exception 'This order is %, so its pieces are already off it.', o.status;
  end if;

  select * into l from order_lines where order_id = p_order_id and line = p_line;
  if not found then
    raise exception 'That item is no longer on the order.';
  end if;

  if not coalesce(p_undo, false) then
    q := l.qty - l.returned_qty - l.rejected_qty;
    if q <= 0 then
      return l.rejected_qty;
    end if;
    perform public.order_line_patch(p_order_id, p_line, jsonb_build_object(
      'rejected_qty', l.rejected_qty + q,
      'reject_reason', coalesce(p_reason, 'other'),
      -- Off the shelf already: it's on its way back.
      'back_due', l.back_due + case when o.stock_taken then q else 0 end));
    update orders set partial_check = false where order_id = p_order_id;
    return l.rejected_qty + q;
  end if;

  q := l.rejected_qty;
  if q = 0 then
    return 0;
  end if;
  if l.back_received_qty + l.back_damaged_qty > 0 then
    raise exception 'This piece was already received back. Undo that first (↺ next to "received").';
  end if;
  dec := least(l.back_due, q);
  -- Handed back before pieces came back in two steps: it went back on the
  -- shelf then, so it comes off it again.
  if o.stock_taken and q > dec then
    perform public.adjust_size_stock(l.product_id, l.size, -(q - dec));
  end if;
  perform public.order_line_patch(p_order_id, p_line, jsonb_build_object(
    'rejected_qty', 0, 'reject_reason', null, 'back_due', l.back_due - dec));
  return 0;
end;
$$;
revoke all on function public.admin_reject_item(text, int, boolean, text) from public, anon;
grant execute on function public.admin_reject_item(text, int, boolean, text) to authenticated;

-- A status change and its stock, for the admin (update_order_status) and the
-- courier's own updates (courier_moves_order). As in 20261103140000, plus:
--   → returned: pieces off the shelf are coming back (back_due), not put
--     back yet;
--   returned → cancelled: the pieces still coming back go into stock now;
--   returned → anything else: the order holds its pieces again (refused if
--     some were received back already).
create or replace function public.order_set_status(p_order_id text, p_new_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  o   orders%rowtype;
  l   record;
  off boolean := p_new_status = 'cancelled';
  w   int;
begin
  select * into o from orders where order_id = p_order_id for update;
  if not found then
    raise exception 'ORDER_NOT_FOUND';
  end if;
  if o.status = p_new_status then
    update orders set updated_at = now() where order_id = p_order_id;
    return;
  end if;

  -- Leaving "returned".
  if o.status = 'returned' then
    if p_new_status = 'cancelled' then
      -- Whatever is still on its way back is written into stock now.
      for l in select * from order_lines where order_id = p_order_id and back_due > 0 loop
        perform public.adjust_size_stock(l.product_id, l.size, l.back_due);
        perform public.order_line_patch(p_order_id, l.line, jsonb_build_object(
          'back_received_qty', l.back_received_qty + l.back_due, 'back_due', 0, 'back_from_return', 0));
      end loop;
      update orders set status = p_new_status, updated_at = now() where order_id = p_order_id;
      return;
    end if;
    if exists (select 1 from order_lines where order_id = p_order_id and back_from_return > 0 and back_due < back_from_return) then
      raise exception 'Pieces of this order were already received back. Undo that first (↺ next to "received").';
    end if;
    if exists (select 1 from order_lines where order_id = p_order_id and back_from_return > 0) then
      -- Never put back: the order holds them again.
      for l in select * from order_lines where order_id = p_order_id and back_from_return > 0 loop
        perform public.order_line_patch(p_order_id, l.line, jsonb_build_object(
          'back_due', l.back_due - l.back_from_return, 'back_from_return', 0));
      end loop;
      update orders set stock_taken = true where order_id = p_order_id;
    end if;
    select * into o from orders where order_id = p_order_id;
  end if;

  -- Going to "returned": what had left the shelf is coming back.
  if p_new_status = 'returned' then
    if o.stock_taken then
      for l in select * from order_lines where order_id = p_order_id loop
        w := greatest(0, l.qty - l.returned_qty - l.rejected_qty);
        if w > 0 then
          perform public.order_line_patch(p_order_id, l.line, jsonb_build_object(
            'back_due', l.back_due + w, 'back_from_return', w));
        end if;
      end loop;
      update orders set stock_taken = false where order_id = p_order_id;
    end if;
    update orders set status = p_new_status, partial_check = false, updated_at = now() where order_id = p_order_id;
    return;
  end if;

  if off then
    -- Not going out: its pieces go back.
    if o.stock_taken then perform public.order_stock_move(p_order_id, 1); end if;
  elsif o.stock_mode = 'at_order' then
    -- A live order holds its pieces, whatever step it's at.
    if not o.stock_taken then perform public.order_stock_move(p_order_id, -1); end if;
  else
    -- The old rule: taken when delivered, back when it isn't any more.
    if p_new_status = 'delivered' and not o.stock_taken then
      perform public.order_stock_move(p_order_id, -1);
    elsif p_new_status <> 'delivered' and o.stock_taken then
      perform public.order_stock_move(p_order_id, 1);
    end if;
  end if;

  update orders
     set status = p_new_status,
         partial_check = case when p_new_status = 'delivered' then partial_check else false end,
         updated_at = now()
   where order_id = p_order_id;
end;
$$;
revoke all on function public.order_set_status(text, text) from public, anon, authenticated;

create or replace function public.update_order_status(p_order_id text, p_new_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  perform public.order_set_status(p_order_id, p_new_status);
end;
$$;
revoke all on function public.update_order_status(text, text) from public, anon;
grant execute on function public.update_order_status(text, text) to authenticated;

-- A coming-back piece in hand: p_good into stock, p_damaged not. Returns how
-- many of the line are still on their way.
create or replace function public.admin_receive_back(p_order_id text, p_line int, p_good int, p_damaged int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  l record;
  g int := coalesce(p_good, 0);
  d int := coalesce(p_damaged, 0);
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if g < 0 or d < 0 or g + d = 0 then
    raise exception 'Say how many came back (in stock or damaged).';
  end if;
  perform 1 from orders where order_id = p_order_id for update;
  select * into l from order_lines where order_id = p_order_id and line = p_line;
  if not found then
    raise exception 'That item is no longer on the order.';
  end if;
  if g + d > l.back_due then
    raise exception 'Only % of this piece % coming back.', l.back_due, case when l.back_due = 1 then 'is' else 'are' end;
  end if;
  if g > 0 then
    perform public.adjust_size_stock(l.product_id, l.size, g);
  end if;
  perform public.order_line_patch(p_order_id, p_line, jsonb_build_object(
    'back_due', l.back_due - g - d,
    'back_received_qty', l.back_received_qty + g,
    'back_damaged_qty', l.back_damaged_qty + d));
  return l.back_due - g - d;
end;
$$;
revoke all on function public.admin_receive_back(text, int, int, int) from public, anon;
grant execute on function public.admin_receive_back(text, int, int, int) to authenticated;

-- ↺ next to "received": the line's received pieces are coming back again.
create or replace function public.admin_undo_receive_back(p_order_id text, p_line int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l record;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  perform 1 from orders where order_id = p_order_id for update;
  select * into l from order_lines where order_id = p_order_id and line = p_line;
  if not found then
    raise exception 'That item is no longer on the order.';
  end if;
  if l.back_received_qty > 0 then
    -- adjust_size_stock refuses to go below 0: the piece was sold again.
    perform public.adjust_size_stock(l.product_id, l.size, -l.back_received_qty);
  end if;
  perform public.order_line_patch(p_order_id, p_line, jsonb_build_object(
    'back_due', l.back_due + l.back_received_qty + l.back_damaged_qty,
    'back_received_qty', 0, 'back_damaged_qty', 0));
end;
$$;
revoke all on function public.admin_undo_receive_back(text, int) from public, anon;
grant execute on function public.admin_undo_receive_back(text, int) to authenticated;

-- "Nothing came back" on a partly delivered order.
create or replace function public.admin_clear_partial(p_order_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  update orders set partial_check = false where order_id = p_order_id;
end;
$$;
revoke all on function public.admin_clear_partial(text) from public, anon;
grant execute on function public.admin_clear_partial(text) to authenticated;

-- The courier's status moves the order. As in 20261103150000, plus:
-- partly delivered → delivered with partial_check; Return / Paid Return /
-- Steadfast cancelled (not a pickup cancelled) → returned. The stock goes
-- through order_set_status, as the admin's own changes do.
create or replace function public.courier_moves_order()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s      text := lower(regexp_replace(coalesce(new.courier_status, ''), '_approval_pending$', '', 'i'));
  target text;
begin
  if s = '' then
    return null;
  end if;

  insert into order_courier_events (order_id, status) values (new.order_id, new.courier_status);

  if (s = 'delivered' or s ~ 'partial') and new.status in ('pending', 'confirmed', 'processing', 'shipped') then
    target := 'delivered';
  elsif (s ~ '^(paid )?return' or (s ~ 'cancel' and s !~ 'pickup'))
    and new.status in ('pending', 'confirmed', 'processing', 'shipped') then
    -- The parcel is on its way back: its pieces are coming back.
    target := 'returned';
  elsif new.status in ('pending', 'confirmed', 'processing')
    and s <> 'unknown'
    and s !~ '(cancel|return|partial)' then
    -- Booked, picked up, in transit, on hold, a failed attempt: the courier
    -- has it — shipped.
    target := 'shipped';
  end if;

  -- Partly delivered: the admin still says which pieces came back.
  if s ~ 'partial' and new.status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered') then
    update orders set partial_check = true where order_id = new.order_id;
  end if;

  if target is null then
    return null;
  end if;

  perform public.order_set_status(new.order_id, target);
  if s ~ 'partial' then
    update orders set partial_check = true where order_id = new.order_id;
  end if;

  if target = 'delivered' then
    -- The customer's "delivered" email, sent after this commits. The
    -- function checks the key and that the order really is delivered, and
    -- sends it once.
    begin
      perform net.http_post(
        url := 'https://qgvadxivqtlgobfzbdxt.supabase.co/functions/v1/send-status-update',
        body := jsonb_build_object(
          'order_id', new.order_id,
          'status', 'delivered',
          'token', (select token from courier_sync where id = 1)
        ),
        headers := '{"Content-Type": "application/json"}'::jsonb
      );
    exception when others then
      null;
    end;
  end if;

  return null;
end;
$$;
revoke all on function public.courier_moves_order() from public, anon, authenticated;

-- Deleting test orders (as in 20261116130000_admin_code_deletes): pieces
-- still coming back and pieces received damaged never really left either,
-- so they go back into stock too.
create or replace function public.admin_delete_orders(p_ids text[], p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  o record;
  l record;
  n integer := 0;
  bad text;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_ids is null or cardinality(p_ids) = 0 then
    return jsonb_build_object('deleted', 0);
  end if;
  bad := public.admin_check_code('delete_orders', p_code);
  if bad is not null then
    return jsonb_build_object('error', bad);
  end if;

  for o in select order_id, stock_taken from orders where order_id = any(p_ids) for update loop
    if o.stock_taken then
      perform public.order_stock_move(o.order_id, 1);
    end if;
    for l in select * from order_lines where order_id = o.order_id and back_due + back_damaged_qty > 0 loop
      perform public.adjust_size_stock(l.product_id, l.size, l.back_due + l.back_damaged_qty);
    end loop;
    n := n + 1;
  end loop;

  update abandoned_carts set converted_order_id = null where converted_order_id = any(p_ids);
  delete from push_sent where order_id = any(p_ids);
  delete from orders where order_id = any(p_ids);
  return jsonb_build_object('deleted', n);
end;
$$;
revoke all on function public.admin_delete_orders(text[], text) from public, anon;
grant execute on function public.admin_delete_orders(text[], text) to authenticated;
