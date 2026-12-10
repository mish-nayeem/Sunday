-- "Mark what came back" stayed on a partly delivered order after its piece
-- was ✕'d and received. The courier says partial twice — first
-- "partial_delivered_approval_pending", then "partial_delivered" once the
-- shop approves it — and each change raised partial_check again, after the
-- ✕ had cleared it. Now it's raised only the first time the courier says
-- partial, and not at all if a piece is already marked back (as on PAUSE,
-- 20261208120000_partial_check_once). Otherwise as in
-- 20261208120000_door_returns_come_back.

create or replace function public.courier_moves_order()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  s      text := lower(regexp_replace(coalesce(new.courier_status, ''), '_approval_pending$', '', 'i'));
  target text;
  -- Partly delivered, said for the first time, with no piece marked back
  -- yet: only then does the admin still need to say which came back.
  -- "partial_delivered_approval_pending" then "partial_delivered" is one
  -- partial, and a ✕ made before or after the first has already answered it.
  first_partial boolean;
begin
  if s = '' then
    return null;
  end if;

  insert into order_courier_events (order_id, status) values (new.order_id, new.courier_status);

  first_partial := s ~ 'partial'
    and lower(regexp_replace(coalesce(old.courier_status, ''), '_approval_pending$', '', 'i')) !~ 'partial'
    and not exists (
      select 1 from order_lines
       where order_id = new.order_id
         and (rejected_qty > 0 or returned_qty > 0)
    );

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
  if first_partial and new.status in ('pending', 'confirmed', 'processing', 'shipped', 'delivered') then
    update orders set partial_check = true where order_id = new.order_id;
  end if;

  if target is null then
    return null;
  end if;

  perform public.order_set_status(new.order_id, target);
  if first_partial then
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

-- Orders already caught by it: a piece is marked back, so it's answered.
update public.orders o
   set partial_check = false
 where o.partial_check
   and exists (
     select 1 from public.order_lines l
      where l.order_id = o.order_id
        and (l.rejected_qty > 0 or l.returned_qty > 0)
   );
