-- Products → Cash in / out: the admin's own cash book, kept by hand, as on
-- Pause (20261207210000_cash_in_out).
--   in   money received on a day: an amount, what it was (a Steadfast
--        payout, a bKash advance, …), and the orders it was for, ticked;
--   out  money spent on a day: an amount and what for (a salary, …).
-- Only a record: revenue and the order money are worked out as before.

create table if not exists public.cash_moves (
  id          bigint generated always as identity primary key,
  day         date not null,
  direction   text not null check (direction in ('in', 'out')),
  amount      numeric not null check (amount > 0),
  description text not null default '',
  order_ids   text[] not null default '{}',
  by_email    text,
  created_at  timestamptz not null default now()
);

create index if not exists cash_moves_day_idx on public.cash_moves (day desc);

alter table public.cash_moves enable row level security;
drop policy if exists "cash_moves admin read" on public.cash_moves;
create policy "cash_moves admin read" on public.cash_moves
  for select to authenticated using (public.is_admin());
revoke all on public.cash_moves from public, anon, authenticated;
grant select on public.cash_moves to authenticated;

-- Writes go through these, so the day, the amount and the orders are checked.
create or replace function public.admin_add_cash(
  p_direction text, p_amount numeric, p_description text, p_order_ids text[] default '{}', p_day date default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id bigint;
  d date := coalesce(p_day, (now() at time zone 'Asia/Dhaka')::date);
  ids text[] := coalesce(p_order_ids, '{}');
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_direction not in ('in', 'out') then
    raise exception 'BAD_DIRECTION:%', p_direction;
  end if;
  if coalesce(p_amount, 0) <= 0 then
    raise exception 'Type an amount above 0.';
  end if;
  if d > (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'That day hasn''t come yet.';
  end if;
  if p_direction = 'out' and cardinality(ids) > 0 then
    raise exception 'Money out isn''t for orders.';
  end if;
  if exists (select 1 from unnest(ids) x where not exists (select 1 from orders o where o.order_id = x)) then
    raise exception 'One of the ticked orders no longer exists.';
  end if;

  insert into cash_moves (day, direction, amount, description, order_ids, by_email)
  values (d, p_direction, round(p_amount, 2), left(trim(coalesce(p_description, '')), 500),
          (select coalesce(array_agg(distinct x), '{}') from unnest(ids) x),
          nullif(coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'email', ''))
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.admin_delete_cash(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from cash_moves where id = p_id;
end;
$$;

revoke all on function public.admin_add_cash(text, numeric, text, text[], date) from public, anon;
revoke all on function public.admin_delete_cash(bigint) from public, anon;
grant execute on function public.admin_add_cash(text, numeric, text, text[], date) to authenticated;
grant execute on function public.admin_delete_cash(bigint) to authenticated;
