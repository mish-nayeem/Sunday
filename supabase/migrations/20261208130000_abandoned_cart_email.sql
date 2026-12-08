-- Abandoned carts keep the email typed at checkout, so the admin can write
-- to the customer (Orders → Abandoned cart → Email), as on Pause.
-- emailed_at / email_count say whether, and how often, they were written to.

alter table public.abandoned_carts
  add column if not exists customer_email text,
  add column if not exists emailed_at timestamptz,
  add column if not exists email_count integer not null default 0;

-- As in 20261020000000_admin_panel, with the email. p_email has a default,
-- so a checkout page from before this change (no p_email) still saves.
drop function if exists public.save_abandoned_cart(text, text, text, jsonb, numeric);
create or replace function public.save_abandoned_cart(
  p_session_id text, p_name text, p_phone text, p_items jsonb, p_cart_value numeric, p_email text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Only a well-formed address is kept; anything else is left out.
  em text := lower(left(trim(coalesce(p_email, '')), 254));
begin
  if p_session_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'BAD_SESSION';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 50 then
    raise exception 'BAD_ITEMS';
  end if;
  if em !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    em := null;
  end if;
  if not exists (select 1 from abandoned_carts where session_id = p_session_id)
     and not public.check_rate_limit('abandoned_cart', 20, 3600) then
    raise exception 'RATE_LIMITED';
  end if;
  insert into abandoned_carts (session_id, customer_name, customer_phone, customer_email, items, cart_value, last_active)
  values (p_session_id, nullif(left(trim(p_name), 100), ''), nullif(left(trim(p_phone), 30), ''), em,
          p_items, greatest(coalesce(p_cart_value, 0), 0), now())
  on conflict (session_id) do update
     set customer_name = excluded.customer_name, customer_phone = excluded.customer_phone,
         -- An address once typed is kept if the box is cleared later.
         customer_email = coalesce(excluded.customer_email, abandoned_carts.customer_email),
         items = excluded.items, cart_value = excluded.cart_value, last_active = now()
   where abandoned_carts.converted_order_id is null;
end;
$$;
revoke all on function public.save_abandoned_cart(text, text, text, jsonb, numeric, text) from public;
grant execute on function public.save_abandoned_cart(text, text, text, jsonb, numeric, text) to anon, authenticated;
