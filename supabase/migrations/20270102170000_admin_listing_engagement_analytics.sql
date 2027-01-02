-- Aggregate admin-only listing engagement. No user identifiers leave this function.
create or replace function public.admin_marketplace_listing_engagement(
 p_from timestamptz default now()-interval '30 days',
 p_to timestamptz default now()
)
returns table(
 listing_id uuid,
 listing_title text,
 category text,
 event_type text,
 event_count bigint,
 unique_members bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
 if auth.uid() is null or not public.is_app_admin() then
  raise exception 'Administrator access required.';
 end if;
 if p_from is null or p_to is null or p_to < p_from or p_to > now() then
  raise exception 'Choose a valid analytics date range.';
 end if;
 return query
 select i.listing_id,coalesce(l.title,'[Listing removed]')::text,i.category,i.event_type,
        count(*)::bigint,count(distinct i.user_id)::bigint
 from public.listing_interactions i
 left join public.listings l on l.id=i.listing_id
 where i.created_at>=p_from and i.created_at<p_to
 group by i.listing_id,l.title,i.category,i.event_type
 order by count(*) desc
 limit 500;
end;
$$;
revoke all on function public.admin_marketplace_listing_engagement(timestamptz,timestamptz) from public,anon;
grant execute on function public.admin_marketplace_listing_engagement(timestamptz,timestamptz) to authenticated;
comment on function public.admin_marketplace_listing_engagement(timestamptz,timestamptz) is 'Admin-only listing engagement aggregates; no member identifiers are returned.';