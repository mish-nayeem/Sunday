-- Products / Inventory → Stock in / out: every change to a product's stock,
-- size by size, with why — so the admin can see, day by day, which pieces
-- left stock (sold, an order back on) and which came back in (received back
-- at the door, an order cancelled, a restock typed in by hand).
--
-- As on Pause (20261117160000_stock_moves). A trigger on products
-- (size_stock) writes the log, so nothing that changes stock had to change.
-- It tells what moved the stock from the function that was running
-- (PG_CONTEXT, the call stack): create_order (a checkout), order_set_status
-- (a status change, by the admin or the courier: an order delivered under
-- the old rule, cancelled, back on), admin_receive_back and the rest. A
-- change with no function around it is the admin editing the product. The
-- log never stands in the way: if writing it fails, the stock change still
-- goes through.

create table if not exists public.stock_moves (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  product_id   text not null,
  product_name text,
  size         text not null,
  -- + came into stock, − left it.
  delta        integer not null,
  -- sold | status | came_back | undo_back | order_deleted | exchange | edit | new | other
  reason       text not null,
  by_email     text
);

create index if not exists stock_moves_at_idx on public.stock_moves (at desc);
create index if not exists stock_moves_product_idx on public.stock_moves (product_id, at desc);

alter table public.stock_moves enable row level security;

drop policy if exists "stock_moves admin read" on public.stock_moves;
create policy "stock_moves admin read" on public.stock_moves
  for select to authenticated using (public.is_admin());

revoke all on public.stock_moves from public, anon, authenticated;
grant select on public.stock_moves to authenticated;

create or replace function public.log_stock_move()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ctx  text;
  why  text;
  who  text;
  k    text;
  was  integer;
  now_ integer;
begin
  if tg_op = 'UPDATE' and new.size_stock is not distinct from old.size_stock then
    return new;
  end if;

  begin
    get diagnostics ctx = pg_context;
    -- Innermost first. This function's own line is always there (and a
    -- DO block shows as inline_code_block): no other function means
    -- nothing was running but the edit itself: someone edited the product.
    why := case
      when tg_op = 'INSERT' then 'new'
      when ctx ~ 'function (\w+\.)?create_order\(' then 'sold'
      when ctx ~ 'function (\w+\.)?admin_undo_receive_back\(' then 'undo_back'
      when ctx ~ 'function (\w+\.)?admin_receive_back\(' then 'came_back'
      when ctx ~ 'function (\w+\.)?admin_delete_orders\(' then 'order_deleted'
      when ctx ~ 'function (\w+\.)?admin_process_return\(' then 'exchange'
      when ctx ~ 'function (\w+\.)?(order_set_status|update_order_status|courier_moves_order)\(' then 'status'
      when ctx !~ 'function (?!(\w+\.)?log_stock_move\(|inline_code_block)' then 'edit'
      else 'other'
    end;
    who := nullif(coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'email', '');

    for k in
      select jsonb_object_keys(coalesce(new.size_stock, '{}'::jsonb))
      union
      select jsonb_object_keys(case when tg_op = 'UPDATE' then coalesce(old.size_stock, '{}'::jsonb) else '{}'::jsonb end)
    loop
      now_ := coalesce(floor((new.size_stock ->> k)::numeric)::int, 0);
      was  := case when tg_op = 'UPDATE' then coalesce(floor((old.size_stock ->> k)::numeric)::int, 0) else 0 end;
      if now_ <> was then
        insert into stock_moves (product_id, product_name, size, delta, reason, by_email)
        values (new.id::text, new.name, k, now_ - was, why, who);
      end if;
    end loop;
  exception when others then
    -- The log is a record, not a rule: a sale or an edit never fails over it.
    raise warning 'log_stock_move: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.log_stock_move() from public, anon, authenticated;

drop trigger if exists products_log_stock on public.products;
create trigger products_log_stock
  after insert or update of size_stock on public.products
  for each row execute function public.log_stock_move();
