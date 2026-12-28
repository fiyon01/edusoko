-- Aggregate search demand without storing user identities or raw search sessions.
create table if not exists public.marketplace_search_term_daily (
  search_term text not null,
  search_date date not null default current_date,
  search_count integer not null default 0 check (search_count >= 0),
  last_searched_at timestamptz not null default now(),
  primary key (search_term, search_date)
);

alter table public.marketplace_search_term_daily enable row level security;
revoke all on public.marketplace_search_term_daily from anon, authenticated, public;

create or replace function public.record_marketplace_search(p_term text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_term text;
begin
  v_term := lower(trim(regexp_replace(coalesce(p_term, ''), '[^[:alnum:] -]', ' ', 'g')));
  v_term := trim(regexp_replace(v_term, '\s+', ' ', 'g'));

  if length(v_term) < 2 or length(v_term) > 60
     or v_term ~ '[0-9]{5,}'
     or position('@' in coalesce(p_term, '')) > 0 then
    return;
  end if;

  insert into public.marketplace_search_term_daily (search_term, search_date, search_count, last_searched_at)
  values (v_term, current_date, 1, now())
  on conflict (search_term, search_date)
  do update set
    search_count = least(public.marketplace_search_term_daily.search_count + 1, 1000000),
    last_searched_at = now();
end;
$$;

create or replace function public.get_popular_marketplace_searches()
returns table (search_term text, search_count bigint)
language sql
stable
security definer
set search_path = public
as $$
  select d.search_term, sum(d.search_count)::bigint as search_count
  from public.marketplace_search_term_daily d
  where d.search_date >= current_date - 29
    and d.search_term not in ('school items', 'items', 'marketplace', 'things')
  group by d.search_term
  having sum(d.search_count) >= 3
  order by sum(d.search_count) desc, max(d.last_searched_at) desc, d.search_term asc
  limit 5;
$$;

revoke all on function public.record_marketplace_search(text) from public;
revoke all on function public.get_popular_marketplace_searches() from public;
grant execute on function public.record_marketplace_search(text) to anon, authenticated;
grant execute on function public.get_popular_marketplace_searches() to anon, authenticated;
