-- Overview → SUPABASE BILL: PAUSE and SUNDAY share one Supabase Pro
-- organization; each month the admin types in both shops' egress from
-- Supabase → the organization → Usage, and the panel works out who pays
-- what (src/admin/lib/billSplit.js). One row a month. Admin only: no one
-- else reads or writes it.

create table if not exists public.supabase_bill_months (
  month             text primary key check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  pause_egress_gb   numeric not null default 0 check (pause_egress_gb >= 0),
  sunday_egress_gb  numeric not null default 0 check (sunday_egress_gb >= 0),
  pause_cached_gb   numeric not null default 0 check (pause_cached_gb >= 0),
  sunday_cached_gb  numeric not null default 0 check (sunday_cached_gb >= 0),
  extra_usd         numeric not null default 0 check (extra_usd >= 0),
  extra_shop        text check (extra_shop in ('pause', 'sunday')),
  note              text not null default '' check (length(note) <= 300),
  updated_at        timestamptz not null default now()
);

alter table public.supabase_bill_months enable row level security;

drop policy if exists "Admin reads the Supabase bill" on public.supabase_bill_months;
create policy "Admin reads the Supabase bill" on public.supabase_bill_months
  for select to authenticated using (public.is_admin());

drop policy if exists "Admin writes the Supabase bill" on public.supabase_bill_months;
create policy "Admin writes the Supabase bill" on public.supabase_bill_months
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.supabase_bill_months from anon;
grant select, insert, update, delete on public.supabase_bill_months to authenticated;
