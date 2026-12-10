-- Overview → Orders by source: visits from each tracked link (utm_source /
-- utm_campaign) in a date range, counted once per visitor session — the
-- same as on PAUSE. Admin only.

create or replace function public.admin_utm_visits(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;

  return (
    select coalesce(jsonb_agg(jsonb_build_object(
        'source', s.utm_source,
        'campaign', s.utm_campaign,
        'visits', s.visits
      )), '[]'::jsonb)
    from (
      select utm_source, utm_campaign, count(distinct session_id) as visits
        from page_views
       where utm_source is not null
         and created_at >= p_from
         and created_at < p_to
       group by utm_source, utm_campaign
    ) s
  );
end;
$$;

revoke all on function public.admin_utm_visits(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_utm_visits(timestamptz, timestamptz) to authenticated;
