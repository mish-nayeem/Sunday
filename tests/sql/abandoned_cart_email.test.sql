-- Abandoned carts keep the checkout's email (20261208130000_abandoned_cart_email).
\set ON_ERROR_STOP 1
begin;
set local role anon;
-- A cart with an email (kept lower-case).
select public.save_abandoned_cart('11111111-1111-4111-8111-111111111111', 'Rafi', '01711111111',
  '[{"id":"p","name":"Tee","size":"M","qty":1}]'::jsonb, 1000, ' Rafi@Example.COM ');
-- A page from before the change: no p_email at all — still saves.
select public.save_abandoned_cart(p_session_id => '22222222-2222-4222-8222-222222222222', p_name => 'Old', p_phone => '',
  p_items => '[{"id":"p","name":"Tee","size":"M","qty":1}]'::jsonb, p_cart_value => 1000);
-- Not an email: left out.
select public.save_abandoned_cart('33333333-3333-4333-8333-333333333333', 'X', '', '[{"id":"p","name":"Tee","qty":1}]'::jsonb, 500, 'not-an-email');
-- The same cart saved again with the box cleared keeps the address.
select public.save_abandoned_cart('11111111-1111-4111-8111-111111111111', 'Rafi', '01711111111',
  '[{"id":"p","name":"Tee","size":"M","qty":2}]'::jsonb, 2000, '');
reset role;
do $$
begin
  if (select customer_email from abandoned_carts where session_id = '11111111-1111-4111-8111-111111111111') <> 'rafi@example.com' then
    raise exception 'email not kept: %', (select customer_email from abandoned_carts where session_id = '11111111-1111-4111-8111-111111111111');
  end if;
  if (select cart_value from abandoned_carts where session_id = '11111111-1111-4111-8111-111111111111') <> 2000 then raise exception 'second save lost'; end if;
  if not exists (select 1 from abandoned_carts where session_id = '22222222-2222-4222-8222-222222222222' and customer_email is null) then raise exception 'old page call failed'; end if;
  if (select customer_email from abandoned_carts where session_id = '33333333-3333-4333-8333-333333333333') is not null then raise exception 'bad email kept'; end if;
  raise notice 'ok: email kept (lower-case), kept when cleared, bad one dropped, old pages still save';
end $$;
-- A visitor still can't read the list.
set local role anon;
do $$
declare n int;
begin
  begin
    select count(*) into n from abandoned_carts;
  exception when insufficient_privilege then n := 0;
  end;
  if n > 0 then raise exception 'anon can read abandoned carts'; end if;
  raise notice 'ok: visitors cannot read the carts';
end $$;
rollback;
