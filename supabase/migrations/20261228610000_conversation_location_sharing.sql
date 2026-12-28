-- Conversation-level private map pins and consent-based live location sharing.
-- Fixed pins are retained in the conversation; live coordinates expire automatically.

create table if not exists public.conversation_location_pins (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  label text not null check (char_length(label) between 3 and 120),
  landmark text not null default '' check (char_length(landmark) <= 240),
  latitude double precision not null check (latitude between -5.5 and 5.5),
  longitude double precision not null check (longitude between 33 and 42.5),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists conversation_location_pins_conversation_created_idx
  on public.conversation_location_pins(conversation_id, created_at desc);

create table if not exists public.conversation_live_locations (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  latitude double precision not null check (latitude between -5.5 and 5.5),
  longitude double precision not null check (longitude between 33 and 42.5),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_live_locations_expiry_idx on public.conversation_live_locations(expires_at);

alter table public.conversation_location_pins enable row level security;
alter table public.conversation_live_locations enable row level security;
revoke all on public.conversation_location_pins, public.conversation_live_locations from anon, authenticated;
grant select on public.conversation_location_pins, public.conversation_live_locations to authenticated;

drop policy if exists "Conversation participants read shared pins" on public.conversation_location_pins;
create policy "Conversation participants read shared pins" on public.conversation_location_pins
for select to authenticated using (exists (
  select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.buyer_id, c.seller_id)
));
drop policy if exists "Conversation participants read live locations" on public.conversation_live_locations;
create policy "Conversation participants read live locations" on public.conversation_live_locations
for select to authenticated using (expires_at > now() and auth.uid() in (
  select c.buyer_id from public.conversations c where c.id = conversation_id
  union
  select c.seller_id from public.conversations c where c.id = conversation_id
));

create or replace function public.share_conversation_location_pin(
  p_conversation_id uuid, p_label text, p_landmark text, p_latitude double precision, p_longitude double precision
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare pin_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.conversations c where c.id = p_conversation_id and auth.uid() in (c.buyer_id,c.seller_id)
  ) then raise exception 'Only conversation participants can share a location.'; end if;
  if exists (
    select 1 from public.conversations c join public.listings l on l.id=c.listing_id
    where c.id=p_conversation_id and l.listing_type in ('sale','exchange')
  ) and not exists (
    select 1 from public.connection_fee_payments p
    join public.conversations c on c.id=p.conversation_id
    where p.conversation_id=p_conversation_id and p.buyer_id=c.buyer_id and p.status='paid'
  ) then raise exception 'Unlock this conversation with the KSh 50 connection fee before sharing locations.'; end if;
  if char_length(trim(coalesce(p_label,''))) not between 3 and 120 then raise exception 'Enter a location name between 3 and 120 characters.'; end if;
  if char_length(coalesce(p_landmark,'')) > 240 then raise exception 'Landmark must be 240 characters or fewer.'; end if;
  if p_latitude is null or p_longitude is null or p_latitude not between -5.5 and 5.5 or p_longitude not between 33 and 42.5 then
    raise exception 'Enter valid Kenya map coordinates.'; end if;
  insert into public.conversation_location_pins(conversation_id,label,landmark,latitude,longitude,created_by)
  values(p_conversation_id,trim(p_label),trim(coalesce(p_landmark,'')),p_latitude,p_longitude,auth.uid())
  returning id into pin_id;
  return pin_id;
end;
$$;
revoke all on function public.share_conversation_location_pin(uuid,text,text,double precision,double precision) from public,anon;
grant execute on function public.share_conversation_location_pin(uuid,text,text,double precision,double precision) to authenticated;

create or replace function public.start_conversation_live_location(
  p_conversation_id uuid, p_latitude double precision, p_longitude double precision, p_duration_minutes integer
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.conversations c where c.id=p_conversation_id and auth.uid() in (c.buyer_id,c.seller_id)
  ) then raise exception 'Only conversation participants can share live location.'; end if;
  if exists (
    select 1 from public.conversations c join public.listings l on l.id=c.listing_id
    where c.id=p_conversation_id and l.listing_type in ('sale','exchange')
  ) and not exists (
    select 1 from public.connection_fee_payments p join public.conversations c on c.id=p.conversation_id
    where p.conversation_id=p_conversation_id and p.buyer_id=c.buyer_id and p.status='paid'
  ) then raise exception 'Unlock this conversation with the KSh 50 connection fee before sharing locations.'; end if;
  if p_duration_minutes not in (15,30,60) then raise exception 'Choose a live-sharing duration of 15, 30 or 60 minutes.'; end if;
  if p_latitude is null or p_longitude is null or p_latitude not between -5.5 and 5.5 or p_longitude not between 33 and 42.5 then
    raise exception 'Your device returned invalid map coordinates.'; end if;
  insert into public.conversation_live_locations(conversation_id,user_id,latitude,longitude,expires_at,updated_at)
  values(p_conversation_id,auth.uid(),p_latitude,p_longitude,now()+make_interval(mins=>p_duration_minutes),now())
  on conflict (conversation_id,user_id) do update set latitude=excluded.latitude,longitude=excluded.longitude,
    expires_at=excluded.expires_at,updated_at=now();
end;
$$;
revoke all on function public.start_conversation_live_location(uuid,double precision,double precision,integer) from public,anon;
grant execute on function public.start_conversation_live_location(uuid,double precision,double precision,integer) to authenticated;

create or replace function public.update_conversation_live_location(
  p_conversation_id uuid, p_latitude double precision, p_longitude double precision
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_latitude is null or p_longitude is null
     or p_latitude not between -5.5 and 5.5 or p_longitude not between 33 and 42.5 then
    raise exception 'Valid location and sign-in are required.'; end if;
  update public.conversation_live_locations set latitude=p_latitude,longitude=p_longitude,updated_at=now()
  where conversation_id=p_conversation_id and user_id=auth.uid() and expires_at>now();
  if not found then raise exception 'Your live location session has expired. Start sharing again.'; end if;
end;
$$;
revoke all on function public.update_conversation_live_location(uuid,double precision,double precision) from public,anon;
grant execute on function public.update_conversation_live_location(uuid,double precision,double precision) to authenticated;

create or replace function public.stop_conversation_live_location(p_conversation_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  delete from public.conversation_live_locations where conversation_id=p_conversation_id and user_id=auth.uid();
end;
$$;
revoke all on function public.stop_conversation_live_location(uuid) from public,anon;
grant execute on function public.stop_conversation_live_location(uuid) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='conversation_location_pins'
  ) then alter publication supabase_realtime add table public.conversation_location_pins; end if;
  if not exists (
    select 1 from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='conversation_live_locations'
  ) then alter publication supabase_realtime add table public.conversation_live_locations; end if;
end;
$$;

comment on table public.conversation_location_pins is 'Fixed locations voluntarily shared only within a buyer-seller conversation.';
comment on table public.conversation_live_locations is 'Short-lived, consent-based live coordinates visible only to the two conversation participants.';


create or replace function public.delete_conversation_location_pin(p_pin_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  delete from public.conversation_location_pins p
  where p.id=p_pin_id and p.created_by=auth.uid()
    and exists (select 1 from public.conversations c
      where c.id=p.conversation_id and auth.uid() in (c.buyer_id,c.seller_id));
  if not found then raise exception 'Only the person who shared this pin can remove it.'; end if;
end;
$$;
revoke all on function public.delete_conversation_location_pin(uuid) from public,anon;
grant execute on function public.delete_conversation_location_pin(uuid) to authenticated;
