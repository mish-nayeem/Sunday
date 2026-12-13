-- supabase_bill_months (20261213120000): the admin keeps a month's egress;
-- nobody else reads or writes it. Runs on the throwaway database only.
\set ON_ERROR_STOP on

set role authenticated;
set request.jwt.claims = '{"email":"sundayclothin@gmail.com"}';
insert into public.supabase_bill_months (month, pause_egress_gb, sunday_egress_gb) values ('2026-12', 120, 40);
update public.supabase_bill_months set sunday_egress_gb = 45 where month = '2026-12';
do $$
begin
  if (select sunday_egress_gb from public.supabase_bill_months where month = '2026-12') <> 45 then raise exception 'admin update lost'; end if;
  begin
    insert into public.supabase_bill_months (month) values ('2026-13');
    raise exception 'a month 13 went in';
  exception when check_violation then null;
  end;
  begin
    insert into public.supabase_bill_months (month, pause_egress_gb) values ('2027-01', -1);
    raise exception 'a negative GB went in';
  exception when check_violation then null;
  end;
  raise notice 'ok: the admin keeps the month, bad numbers refused';
end $$;

set request.jwt.claims = '{"email":"someone@example.com"}';
do $$
begin
  if (select count(*) from public.supabase_bill_months) <> 0 then raise exception 'a customer read the bill'; end if;
  begin
    insert into public.supabase_bill_months (month) values ('2027-02');
    raise exception 'a customer wrote the bill';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok: a signed-in customer sees and writes nothing';
end $$;

reset request.jwt.claims;
set role anon;
do $$
begin
  begin
    perform 1 from public.supabase_bill_months limit 1;
    raise exception 'anon read the bill';
  exception when insufficient_privilege then null;
  end;
  raise notice 'ok: anon refused';
end $$;
reset role;
