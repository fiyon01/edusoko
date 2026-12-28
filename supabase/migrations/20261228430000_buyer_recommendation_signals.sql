-- Private behavioural signals for relevant buyer recommendations.
create table if not exists public.listing_interactions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 category text not null,
 item_variant text,
 listing_type text not null,
 item_location text,
 event_type text not null check (event_type in ('view','click','message','save','purchase')),
 created_at timestamptz not null default now()
);
create index if not exists listing_interactions_user_recent_idx on public.listing_interactions(user_id, created_at desc);
alter table public.listing_interactions enable row level security;
drop policy if exists "Members read own listing interactions" on public.listing_interactions;
create policy "Members read own listing interactions" on public.listing_interactions for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.listing_interactions from anon, authenticated, public;
grant select on public.listing_interactions to authenticated;
create or replace function public.record_listing_interaction(p_listing_id uuid, p_event_type text default 'view')
returns void language plpgsql security definer set search_path = public as $$
declare
 v_user uuid := auth.uid();
 v_listing public.listings%rowtype;
begin
 if v_user is null or p_event_type is null or p_event_type not in ('view','click','message','save','purchase') then return; end if;
 select * into v_listing from public.listings where id = p_listing_id and status = 'active';
 if not found or v_listing.seller_id = v_user then return; end if;
 if exists (select 1 from public.listing_interactions where user_id = v_user and listing_id = p_listing_id and event_type = p_event_type and created_at > now() - interval '30 minutes') then return; end if;
 insert into public.listing_interactions(user_id,listing_id,category,item_variant,listing_type,item_location,event_type)
 values(v_user,p_listing_id,v_listing.category,v_listing.item_variant,v_listing.listing_type,v_listing.item_location,p_event_type);
end;
$$;
revoke all on function public.record_listing_interaction(uuid,text) from public;
grant execute on function public.record_listing_interaction(uuid,text) to authenticated;
comment on table public.listing_interactions is 'Private, minimised behavioural signals used to personalise buyer recommendations.';
