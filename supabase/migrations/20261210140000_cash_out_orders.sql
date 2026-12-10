-- Cash in / out: money out can be for orders too — an exchange's second
-- parcel whose delivery charge the shop paid. Otherwise as in
-- 20261208170000_cash_in_out.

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

revoke all on function public.admin_add_cash(text, numeric, text, text[], date) from public, anon;
grant execute on function public.admin_add_cash(text, numeric, text, text[], date) to authenticated;
