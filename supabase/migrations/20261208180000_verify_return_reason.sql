-- Admin → Support → Return / exchange: the reason the customer picked is
-- checked by the admin. Customers can pick any reason (and "wrong size
-- received" makes the exchange free for them), so the admin either keeps it
-- (✓ Valid) or picks the right one. The corrected reason is the request's
-- reason from then on — the exchange fee and the refund rules follow it —
-- and what the customer picked is kept in customer_reason.

alter table public.order_returns
  add column if not exists customer_reason text,
  add column if not exists reason_checked_at timestamptz;

-- p_reason null: the customer's reason is right, just mark it checked.
create or replace function public.admin_set_return_reason(p_id bigint, p_reason text default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r order_returns%rowtype;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  select * into r from order_returns where id = p_id for update;
  if not found then
    raise exception 'That request no longer exists.';
  end if;
  if r.status not in ('open', 'approved') then
    raise exception 'This request is already %, so its reason stays as it was settled.', r.status;
  end if;

  if p_reason is null or p_reason = r.reason then
    update order_returns set reason_checked_at = now() where id = p_id;
    return r.reason;
  end if;

  if p_reason not in ('Wrong size ordered', 'Wrong size received', 'Wrong item received', 'Faulty or damaged product received') then
    raise exception 'BAD_REASON:%', p_reason;
  end if;
  if r.kind = 'refund' and p_reason = 'Wrong size ordered' then
    raise exception 'A size the customer ordered wrong is exchanged, never refunded.';
  end if;

  update order_returns
     set customer_reason = coalesce(customer_reason, reason),
         reason = p_reason,
         reason_checked_at = now()
   where id = p_id;
  return p_reason;
end;
$$;

revoke all on function public.admin_set_return_reason(bigint, text) from public, anon;
grant execute on function public.admin_set_return_reason(bigint, text) to authenticated;
