-- Admin-only access to aggregated marketplace search demand.
create or replace function public.admin_marketplace_search_demand(
  p_from date default current_date - 29,
  p_to date default current_date
)
returns table(search_term text,searches bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > current_date then raise exception 'Choose a valid search date range.'; end if;
  return query
  select d.search_term,sum(d.search_count)::bigint
  from public.marketplace_search_term_daily d
  where d.search_date between p_from and p_to
    and d.search_term not in ('school items','items','marketplace','things')
  group by d.search_term order by sum(d.search_count) desc,d.search_term asc limit 20;
end;
$$;
revoke all on function public.admin_marketplace_search_demand(date,date) from public,anon;
grant execute on function public.admin_marketplace_search_demand(date,date) to authenticated;
comment on function public.admin_marketplace_search_demand(date,date) is 'Admin-only aggregated search demand; returns terms and counts without user identities.';