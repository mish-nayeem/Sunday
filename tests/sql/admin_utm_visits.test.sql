-- admin_utm_visits (20261210150000): visits per tracked link in a range,
-- once per session; admin only. Runs on the throwaway database only.
\set ON_ERROR_STOP on

insert into public.page_views (session_id, path, utm_source, utm_campaign, created_at) values
  ('u1', '/', 'instagram', 'reel', now() - interval '1 day'),
  ('u1', '/shop', 'instagram', 'reel', now() - interval '1 day'),
  ('u2', '/', 'instagram', 'reel', now() - interval '2 days'),
  ('u3', '/', 'facebook', null, now() - interval '40 days'),
  ('u4', '/', null, null, now());

set request.jwt.claims = '{"email":"sundayclothin@gmail.com"}';
do $$
declare v jsonb := public.admin_utm_visits(now() - interval '30 days', now() + interval '1 minute');
begin
  if jsonb_array_length(v) <> 1 then raise exception 'expected one source, got %', v; end if;
  if (v -> 0 ->> 'source') <> 'instagram' or (v -> 0 ->> 'visits')::int <> 2 then raise exception 'wrong count: %', v; end if;
  raise notice 'ok: tracked visits counted once per session, in the range';
end $$;

set request.jwt.claims = '{"email":"someone@example.com"}';
do $$
begin
  perform public.admin_utm_visits(now() - interval '30 days', now());
  raise exception 'a customer read the visits';
exception when others then
  if sqlerrm !~ 'NOT_ALLOWED' then raise; end if;
  raise notice 'ok: only the admin';
end $$;
reset request.jwt.claims;
