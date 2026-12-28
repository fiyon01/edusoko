-- Optional, manually quoted delivery for existing direct-sale transactions.
-- Self-collection remains the default. No rider dispatch or buyer/seller product
-- payments are handled by this migration.

create table if not exists public.delivery_requests (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null unique references public.marketplace_transactions(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'requested'
    check (status in ('requested','awaiting_quote','quote_offered','quote_declined','ready_for_assignment','cancelled','issue')),
  quote_kes integer check (quote_kes is null or quote_kes > 0),
  quote_payer text not null default 'buyer' check (quote_payer in ('buyer','seller')),
  quote_note text not null default '' check (char_length(quote_note) <= 500),
  quoted_by uuid references auth.users(id) on delete set null,
  quoted_at timestamptz,
  buyer_quote_accepted_at timestamptz,
  seller_quote_accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint delivery_participants_distinct check (buyer_id <> seller_id)
);

create index if not exists delivery_requests_status_created_idx on public.delivery_requests(status, created_at desc);
create index if not exists delivery_requests_buyer_created_idx on public.delivery_requests(buyer_id, created_at desc);
create index if not exists delivery_requests_seller_created_idx on public.delivery_requests(seller_id, created_at desc);

create table if not exists public.delivery_locations (
  id uuid primary key default gen_random_uuid(),
  delivery_request_id uuid not null references public.delivery_requests(id) on delete cascade,
  location_type text not null check (location_type in ('pickup','dropoff')),
  address_label text not null check (char_length(address_label) between 4 and 240),
  landmark text not null default '' check (char_length(landmark) <= 240),
  latitude double precision check (latitude is null or latitude between -4.0 and 5.0),
  longitude double precision check (longitude is null or longitude between 33.0 and 42.5),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(delivery_request_id, location_type)
);

alter table public.delivery_requests enable row level security;
alter table public.delivery_locations enable row level security;
revoke all on public.delivery_requests from anon, authenticated;
revoke all on public.delivery_locations from anon, authenticated;
grant select on public.delivery_requests, public.delivery_locations to authenticated;

drop policy if exists "Delivery participants and admins can read requests" on public.delivery_requests;
create policy "Delivery participants and admins can read requests"
on public.delivery_requests for select to authenticated
using (auth.uid() in (buyer_id, seller_id) or public.is_app_admin());

drop policy if exists "Delivery participants and admins can read locations" on public.delivery_locations;
create policy "Delivery participants and admins can read locations"
on public.delivery_locations for select to authenticated
using (exists (
  select 1 from public.delivery_requests d where d.id = delivery_request_id
    and (auth.uid() in (d.buyer_id, d.seller_id) or public.is_app_admin())
));

create or replace function public.delivery_request_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists delivery_requests_updated_at on public.delivery_requests;
create trigger delivery_requests_updated_at before update on public.delivery_requests
for each row execute function public.delivery_request_set_updated_at();
drop trigger if exists delivery_locations_updated_at on public.delivery_locations;
create trigger delivery_locations_updated_at before update on public.delivery_locations
for each row execute function public.delivery_request_set_updated_at();

-- Buyer explicitly opts in. The KSh 50 conversation unlock must already be paid.
create or replace function public.request_transaction_delivery(
  p_transaction_id uuid, p_dropoff_address text, p_dropoff_landmark text default '',
  p_latitude double precision default null, p_longitude double precision default null
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.marketplace_transactions%rowtype; delivery_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  select * into t from public.marketplace_transactions where id=p_transaction_id for update;
  if not found or t.buyer_id <> auth.uid() then raise exception 'Only the buyer can request delivery.'; end if;
  if t.status in ('completed','cancelled','disputed') then raise exception 'Delivery cannot be requested for this transaction.'; end if;
  if t.payment_status <> 'confirmed' then raise exception 'Delivery can be requested after the seller confirms receipt of the product payment.'; end if;
  if not exists(select 1 from public.connection_fee_payments p where p.conversation_id=t.conversation_id and p.buyer_id=t.buyer_id and p.status='paid') then
    raise exception 'Pay the KSh 50 connection fee in the conversation before sharing a delivery location.';
  end if;
  if char_length(trim(coalesce(p_dropoff_address,''))) < 4 or char_length(trim(p_dropoff_address)) > 240 then raise exception 'Enter a clear Nairobi delivery address or location.'; end if;
  if char_length(coalesce(p_dropoff_landmark,'')) > 240 then raise exception 'Landmark must be 240 characters or fewer.'; end if;
  if (p_latitude is null) <> (p_longitude is null) then raise exception 'Provide both map coordinates or leave both blank.'; end if;
  insert into public.delivery_requests(transaction_id,buyer_id,seller_id,status)
  values(t.id,t.buyer_id,t.seller_id,'requested')
  on conflict (transaction_id) do update set updated_at=now()
  where public.delivery_requests.status in ('requested','awaiting_quote','quote_declined')
  returning id into delivery_id;
  if delivery_id is null then raise exception 'A delivery request already exists and can no longer be changed.'; end if;
  update public.delivery_requests set status='requested',quote_kes=null,quote_note='',quoted_by=null,quoted_at=null,
    buyer_quote_accepted_at=null,seller_quote_accepted_at=null where id=delivery_id;
  insert into public.delivery_locations(delivery_request_id,location_type,address_label,landmark,latitude,longitude,created_by)
  values(delivery_id,'dropoff',trim(p_dropoff_address),trim(coalesce(p_dropoff_landmark,'')),p_latitude,p_longitude,auth.uid())
  on conflict (delivery_request_id,location_type) do update set address_label=excluded.address_label,landmark=excluded.landmark,
    latitude=excluded.latitude,longitude=excluded.longitude,created_by=excluded.created_by;
  perform public.create_notification(t.seller_id,'system','Delivery requested',
    'The buyer requested optional motorcycle delivery. Add the pickup location so EduSoko can prepare a manual quote.',
    '/account/transactions/'||t.id::text,'delivery_request',delivery_id,t.buyer_id);
  return delivery_id;
end;
$$;
revoke all on function public.request_transaction_delivery(uuid,text,text,double precision,double precision) from public,anon;
grant execute on function public.request_transaction_delivery(uuid,text,text,double precision,double precision) to authenticated;

create or replace function public.set_delivery_pickup_location(
  p_delivery_request_id uuid, p_pickup_address text, p_pickup_landmark text default '',
  p_latitude double precision default null, p_longitude double precision default null
)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or d.seller_id <> auth.uid() then raise exception 'Only the seller can provide the pickup location.'; end if;
  if d.status not in ('requested','awaiting_quote') then raise exception 'The pickup location can no longer be changed.'; end if;
  if char_length(trim(coalesce(p_pickup_address,''))) < 4 or char_length(trim(p_pickup_address)) > 240 then raise exception 'Enter a clear pickup address.'; end if;
  if char_length(coalesce(p_pickup_landmark,'')) > 240 then raise exception 'Landmark must be 240 characters or fewer.'; end if;
  if (p_latitude is null) <> (p_longitude is null) then raise exception 'Provide both map coordinates or leave both blank.'; end if;
  insert into public.delivery_locations(delivery_request_id,location_type,address_label,landmark,latitude,longitude,created_by)
  values(d.id,'pickup',trim(p_pickup_address),trim(coalesce(p_pickup_landmark,'')),p_latitude,p_longitude,auth.uid())
  on conflict (delivery_request_id,location_type) do update set address_label=excluded.address_label,landmark=excluded.landmark,
    latitude=excluded.latitude,longitude=excluded.longitude,created_by=excluded.created_by;
  update public.delivery_requests set status='awaiting_quote' where id=d.id;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(d.buyer_id,'system','Pickup location added',
    'The seller added the pickup point. EduSoko operations will prepare a manual delivery quote.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,d.seller_id);
end;
$$;
revoke all on function public.set_delivery_pickup_location(uuid,text,text,double precision,double precision) from public,anon;
grant execute on function public.set_delivery_pickup_location(uuid,text,text,double precision,double precision) to authenticated;

create or replace function public.admin_quote_delivery(
  p_delivery_request_id uuid, p_quote_kes integer, p_quote_payer text, p_quote_note text default ''
)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if p_quote_kes is null or p_quote_kes < 1 or p_quote_kes > 100000 then raise exception 'Enter a valid delivery quote.'; end if;
  if p_quote_payer is null or p_quote_payer not in ('buyer','seller') then raise exception 'Choose who will pay the delivery fee.'; end if;
  if char_length(coalesce(p_quote_note,'')) > 500 then raise exception 'Quote note must be 500 characters or fewer.'; end if;
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or d.status not in ('awaiting_quote','quote_offered') then raise exception 'This delivery is not ready for a quote.'; end if;
  if not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='pickup')
     or not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='dropoff') then
    raise exception 'Both pickup and delivery locations are required before quoting.';
  end if;
  update public.delivery_requests set status='quote_offered',quote_kes=p_quote_kes,quote_payer=p_quote_payer,
    quote_note=trim(coalesce(p_quote_note,'')),quoted_by=auth.uid(),quoted_at=now(),
    buyer_quote_accepted_at=null,seller_quote_accepted_at=null where id=d.id;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(d.buyer_id,'system','Delivery quote ready',
    'EduSoko quoted KSh '||p_quote_kes::text||' for optional delivery. Review and accept or decline.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Delivery quote ready',
    'EduSoko quoted KSh '||p_quote_kes::text||' for optional delivery. Both parties must accept.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
end;
$$;
revoke all on function public.admin_quote_delivery(uuid,integer,text,text) from public,anon;
grant execute on function public.admin_quote_delivery(uuid,integer,text,text) to authenticated;

create or replace function public.respond_to_delivery_quote(p_delivery_request_id uuid,p_accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or auth.uid() not in (d.buyer_id,d.seller_id) then raise exception 'Delivery request not found.'; end if;
  if d.status <> 'quote_offered' then raise exception 'There is no delivery quote awaiting a response.'; end if;
  if not p_accept then
    update public.delivery_requests set status='quote_declined' where id=d.id;
    select * into t from public.marketplace_transactions where id=d.transaction_id;
    perform public.create_notification(case when auth.uid()=d.buyer_id then d.seller_id else d.buyer_id end,
      'system','Delivery quote declined','A participant declined the delivery quote. Self-collection remains available.',
      '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
    return 'declined';
  end if;
  if auth.uid()=d.buyer_id then update public.delivery_requests set buyer_quote_accepted_at=coalesce(buyer_quote_accepted_at,now()) where id=d.id returning * into d;
  else update public.delivery_requests set seller_quote_accepted_at=coalesce(seller_quote_accepted_at,now()) where id=d.id returning * into d; end if;
  if d.buyer_quote_accepted_at is not null and d.seller_quote_accepted_at is not null then
    update public.delivery_requests set status='ready_for_assignment' where id=d.id;
    select * into t from public.marketplace_transactions where id=d.transaction_id;
    perform public.create_notification(d.buyer_id,'system','Delivery agreed','Both parties accepted the manual delivery quote. EduSoko operations can now arrange an approved rider.','/account/transactions/'||t.id::text,'delivery_request',d.id,d.seller_id);
    perform public.create_notification(d.seller_id,'system','Delivery agreed','Both parties accepted the manual delivery quote. EduSoko operations can now arrange an approved rider.','/account/transactions/'||t.id::text,'delivery_request',d.id,d.buyer_id);
    return 'ready_for_assignment';
  end if;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(case when auth.uid()=d.buyer_id then d.seller_id else d.buyer_id end,
    'system','Delivery quote accepted','The other participant accepted the delivery quote. Your response is still required.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  return 'accepted';
end;
$$;
revoke all on function public.respond_to_delivery_quote(uuid,boolean) from public,anon;
grant execute on function public.respond_to_delivery_quote(uuid,boolean) to authenticated;

create or replace function public.cancel_delivery_request(p_delivery_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or auth.uid() not in (d.buyer_id,d.seller_id) then raise exception 'Delivery request not found.'; end if;
  if d.status in ('ready_for_assignment','cancelled','issue') then raise exception 'Contact EduSoko support to change this delivery request.'; end if;
  update public.delivery_requests set status='cancelled' where id=d.id;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(case when auth.uid()=d.buyer_id then d.seller_id else d.buyer_id end,
    'system','Delivery request cancelled','The optional delivery request was cancelled. Self-collection remains available.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
end;
$$;
revoke all on function public.cancel_delivery_request(uuid) from public,anon;
grant execute on function public.cancel_delivery_request(uuid) to authenticated;

comment on table public.delivery_requests is 'Optional Nairobi-first delivery coordination. Self-collection remains the default; delivery quotes are entered manually by EduSoko administrators.';
comment on table public.delivery_locations is 'Private pickup/drop-off locations visible only to transaction participants and authorised EduSoko administrators.';
