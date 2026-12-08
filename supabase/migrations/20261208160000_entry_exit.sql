-- Entry / Exit: the admin's own log of pieces leaving the shelf and coming
-- back, kept by hand, as on Pause (20261207120000, 20261207150000,
-- 20261207170000):
--   exit   the order's pieces taken out and handed to the courier — one tap
--          on the order (or on many) logs every piece on it;
--   entry  a piece back in hand: partly delivered, returned, or exchanged —
--          tapped on that piece of the order.
-- Only a record: stock is untouched (it moves as before, with the order and
-- with "+1 in stock").
--
-- A line is its order and its place in orders.items (order_line).
-- Exchanges: an exchange rewrites the line to the new piece (exchanged_from
-- says what it was), so an exit on an exchanged line logs the new piece,
-- reason 'exchange', counted apart from the line's first exit; an entry
-- with reason 'exchange' logs the old piece — as it went out, or read from
-- exchanged_from.

create table if not exists public.manual_moves (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  direction    text not null check (direction in ('exit', 'entry')),
  order_id     text not null,
  order_line   integer not null,
  product_id   text,
  product_name text,
  size         text,
  qty          integer not null check (qty > 0),
  -- The piece's price on the order, so the day's value is what it sold for.
  price        numeric not null default 0,
  -- exit: courier | exchange. entry: partial | return | exchange | other.
  reason       text not null,
  by_email     text
);

create index if not exists manual_moves_at_idx on public.manual_moves (at desc);
create index if not exists manual_moves_order_idx on public.manual_moves (order_id, order_line);

alter table public.manual_moves enable row level security;
drop policy if exists "manual_moves admin read" on public.manual_moves;
create policy "manual_moves admin read" on public.manual_moves
  for select to authenticated using (public.is_admin());
revoke all on public.manual_moves from public, anon, authenticated;
grant select on public.manual_moves to authenticated;

-- When the move happened: now, or midday (Dhaka) of an earlier day picked
-- for something done but not tapped on the day.
create or replace function public.manual_move_at(p_day date)
returns timestamptz
language sql
stable
set search_path = public
as $$
  select case
    when p_day is null or p_day >= (now() at time zone 'Asia/Dhaka')::date then now()
    else (p_day + time '12:00') at time zone 'Asia/Dhaka'
  end
$$;

-- Exit: every piece on the order not logged out yet. Returns how many.
create or replace function public.admin_mark_exit(p_order_id text, p_day date default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  o     orders%rowtype;
  l     record;
  why   text;
  left_ int;
  n     int := 0;
  who   text := nullif(coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'email', '');
  at_   timestamptz := public.manual_move_at(p_day);
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  select * into o from orders where order_id = p_order_id for update;
  if not found then
    raise exception 'That order no longer exists.';
  end if;
  if o.status = 'cancelled' then
    raise exception 'This order is cancelled — nothing to send out.';
  end if;

  for l in select * from order_lines where order_id = p_order_id order by line loop
    -- An exchanged line: what's left is the new piece, counted on its own.
    why := case when o.items -> l.line ->> 'exchanged_from' is not null then 'exchange' else 'courier' end;
    left_ := l.qty - coalesce((select sum(qty) from manual_moves
                               where order_id = p_order_id and order_line = l.line and direction = 'exit' and reason = why), 0);
    if left_ > 0 then
      insert into manual_moves (at, direction, order_id, order_line, product_id, product_name, size, qty, price, reason, by_email)
      values (at_, 'exit', p_order_id, l.line, l.product_id, l.product_name, l.size, left_, coalesce(l.price, 0), why, who);
      n := n + left_;
    end if;
  end loop;
  return n;
end;
$$;

-- Entry: p_qty pieces of one line back in hand, and why. Returns how many of
-- that line are logged back in all.
create or replace function public.admin_mark_entry(p_order_id text, p_line int, p_qty integer, p_reason text, p_day date default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  l     record;
  was   text;
  done  int;
  old   manual_moves%rowtype;
  pid   text;
  pname text;
  psize text;
  price numeric;
  who   text := nullif(coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'email', '');
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_reason not in ('partial', 'return', 'exchange', 'other') then
    raise exception 'BAD_REASON:%', p_reason;
  end if;
  if coalesce(p_qty, 0) < 1 then
    raise exception 'How many came back? At least 1.';
  end if;
  perform 1 from orders where order_id = p_order_id for update;
  select * into l from order_lines where order_id = p_order_id and line = p_line;
  if not found then
    raise exception 'That item is no longer on the order.';
  end if;
  done := coalesce((select sum(qty) from manual_moves where order_id = p_order_id and order_line = p_line and direction = 'entry'), 0);
  if done + p_qty > l.qty then
    raise exception 'Only % of this piece on the order, % already logged back.', l.qty, done;
  end if;

  pid := l.product_id; pname := l.product_name; psize := l.size; price := coalesce(l.price, 0);
  was := (select items -> p_line ->> 'exchanged_from' from orders where order_id = p_order_id);
  -- The old piece of an exchange coming back: as it went out, if it was
  -- logged out; else from exchanged_from ("M", or "Other Product M").
  if p_reason = 'exchange' and was is not null then
    select * into old from manual_moves
     where order_id = p_order_id and order_line = p_line and direction = 'exit' and reason = 'courier'
     order by at desc limit 1;
    if found then
      pid := old.product_id; pname := old.product_name; psize := old.size; price := old.price;
    elsif position(' ' in trim(was)) = 0 then
      psize := trim(was);
    else
      pid := null;
      psize := regexp_replace(trim(was), '^.*\s', '');
      pname := regexp_replace(trim(was), '\s+\S+$', '');
      select p.id::text, p.price into pid, price from products p where p.name = pname order by p.created_at desc limit 1;
      price := coalesce(price, l.price, 0);
    end if;
  end if;

  insert into manual_moves (at, direction, order_id, order_line, product_id, product_name, size, qty, price, reason, by_email)
  values (public.manual_move_at(p_day), 'entry', p_order_id, p_line, pid, pname, psize, p_qty, price, p_reason, who);
  return done + p_qty;
end;
$$;

-- A move logged by mistake: gone.
create or replace function public.admin_undo_move(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from manual_moves where id = p_id;
end;
$$;

revoke all on function public.manual_move_at(date) from public, anon;
revoke all on function public.admin_mark_exit(text, date) from public, anon;
revoke all on function public.admin_mark_entry(text, int, integer, text, date) from public, anon;
revoke all on function public.admin_undo_move(bigint) from public, anon;
grant execute on function public.manual_move_at(date) to authenticated;
grant execute on function public.admin_mark_exit(text, date) to authenticated;
grant execute on function public.admin_mark_entry(text, int, integer, text, date) to authenticated;
grant execute on function public.admin_undo_move(bigint) to authenticated;

-- Deleting test orders (as in 20261208120000_door_returns_come_back) also
-- removes their Entry / Exit lines.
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
  delete from manual_moves where order_id = any(p_ids);
  delete from orders where order_id = any(p_ids);
  return jsonb_build_object('deleted', n);
end;
$$;
revoke all on function public.admin_delete_orders(text[], text) from public, anon;
grant execute on function public.admin_delete_orders(text[], text) to authenticated;
