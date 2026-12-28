-- Package tracking for manually coordinated EduSoko deliveries.
-- Admins enter rider details and progress updates; no automated dispatch or payments.

alter table public.delivery_requests
  add column if not exists rider_name text,
  add column if not exists rider_phone text,
  add column if not exists rider_vehicle text,
  add column if not exists tracking_code text,
  add column if not exists rider_assigned_at timestamptz,
  add column if not exists package_collected_at timestamptz,
  add column if not exists package_delivered_at timestamptz,
  add column if not exists delivery_issue_note text,
  add column if not exists buyer_received_at timestamptz;

alter table public.delivery_requests
  drop constraint if exists delivery_requests_status_check;
alter table public.delivery_requests
  add constraint delivery_requests_status_check
  check (status in ('requested','awaiting_quote','quote_offered','quote_declined','ready_for_assignment','rider_assigned','picked_up','in_transit','delivered','cancelled','issue'));

create unique index if not exists delivery_requests_tracking_code_uidx
  on public.delivery_requests(tracking_code) where tracking_code is not null;

create table if not exists public.delivery_tracking_events (
  id uuid primary key default gen_random_uuid(),
  delivery_request_id uuid not null references public.delivery_requests(id) on delete cascade,
  status text not null check (status in ('rider_assigned','picked_up','in_transit','delivered','issue')),
  note text not null default '' check (char_length(note) <= 500),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index if not exists delivery_tracking_events_timeline_idx
  on public.delivery_tracking_events(delivery_request_id,created_at asc);

alter table public.delivery_tracking_events enable row level security;
revoke all on public.delivery_tracking_events from anon,authenticated;
grant select on public.delivery_tracking_events to authenticated;
drop policy if exists "Delivery participants and admins read tracking events" on public.delivery_tracking_events;
create policy "Delivery participants and admins read tracking events"
on public.delivery_tracking_events for select to authenticated
using (exists (
  select 1 from public.delivery_requests d
  where d.id=delivery_request_id and (auth.uid() in (d.buyer_id,d.seller_id) or public.is_app_admin())
));

create or replace function public.admin_update_delivery_tracking(
  p_delivery_request_id uuid,
  p_status text,
  p_rider_name text default null,
  p_rider_phone text default null,
  p_rider_vehicle text default null,
  p_note text default ''
)
returns text language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype; code text;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if p_status not in ('rider_assigned','picked_up','in_transit','delivered','issue') then
    raise exception 'Choose a valid delivery progress update.';
  end if;
  if char_length(coalesce(p_note,'')) > 500 then raise exception 'Update note must be 500 characters or fewer.'; end if;
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found then raise exception 'Delivery request not found.'; end if;

  if p_status='rider_assigned' then
    if d.status not in ('ready_for_assignment','rider_assigned') then raise exception 'Both parties must accept the quote before assigning a rider.'; end if;
    if char_length(trim(coalesce(p_rider_name,''))) < 2 then raise exception 'Enter the rider name.'; end if;
    if char_length(trim(coalesce(p_rider_phone,''))) < 7 or char_length(trim(coalesce(p_rider_phone,''))) > 24 then raise exception 'Enter a valid rider phone number.'; end if;
    if char_length(trim(coalesce(p_rider_vehicle,''))) > 120 then raise exception 'Vehicle details must be 120 characters or fewer.'; end if;
    code := coalesce(d.tracking_code,'ES-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)));
    update public.delivery_requests set status='rider_assigned',rider_name=trim(p_rider_name),
      rider_phone=trim(p_rider_phone),rider_vehicle=trim(coalesce(p_rider_vehicle,'')),
      tracking_code=code,rider_assigned_at=coalesce(rider_assigned_at,now()),
      delivery_issue_note=null where id=d.id;
  elsif p_status='picked_up' then
    if d.status <> 'rider_assigned' then raise exception 'A rider must be assigned before confirming collection.'; end if;
    update public.delivery_requests set status='picked_up',package_collected_at=coalesce(package_collected_at,now()) where id=d.id;
  elsif p_status='in_transit' then
    if d.status <> 'picked_up' then raise exception 'The package must be collected before it can be marked in transit.'; end if;
    update public.delivery_requests set status='in_transit' where id=d.id;
  elsif p_status='delivered' then
    if d.status <> 'in_transit' then raise exception 'The package must be in transit before marking it delivered.'; end if;
    update public.delivery_requests set status='delivered',package_delivered_at=coalesce(package_delivered_at,now()) where id=d.id;
  elsif p_status='issue' then
    if d.status not in ('rider_assigned','picked_up','in_transit') then raise exception 'An issue can only be recorded after rider assignment.'; end if;
    update public.delivery_requests set status='issue',delivery_issue_note=trim(coalesce(p_note,'')) where id=d.id;
  end if;

  insert into public.delivery_tracking_events(delivery_request_id,status,note,created_by)
  values(d.id,p_status,trim(coalesce(p_note,'')),auth.uid());

  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(d.buyer_id,'system','Package update',
    case p_status
      when 'rider_assigned' then 'A rider has been assigned to your package. Tracking code: '||coalesce(code,d.tracking_code,'')
      when 'picked_up' then 'Your package has been collected by the rider.'
      when 'in_transit' then 'Your package is on its way to the delivery destination.'
      when 'delivered' then 'The delivery has been marked delivered. Please confirm receipt in EduSoko.'
      else 'There is an update about your delivery. Open your package tracking page for details.'
    end,
    '/account/deliveries','delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Delivery update',
    'The delivery status is now: '||replace(p_status,'_',' ')||'.',
    '/account/deliveries','delivery_request',d.id,auth.uid());
  return coalesce(code,d.tracking_code,p_status);
end;
$$;
revoke all on function public.admin_update_delivery_tracking(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.admin_update_delivery_tracking(uuid,text,text,text,text,text) to authenticated;


create or replace function public.confirm_delivery_received(p_delivery_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype;
begin
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or d.buyer_id <> auth.uid() then raise exception 'Only the buyer can confirm receipt.'; end if;
  if d.status <> 'delivered' then raise exception 'The package must be marked delivered before you can confirm receipt.'; end if;
  if d.buyer_received_at is not null then return; end if;
  update public.delivery_requests set buyer_received_at=now() where id=d.id;
  insert into public.delivery_tracking_events(delivery_request_id,status,note,created_by)
  values(d.id,'delivered','Buyer confirmed receipt of the package.',auth.uid());
  perform public.create_notification(d.seller_id,'system','Buyer confirmed delivery',
    'The buyer confirmed receipt of the delivered package.','/account/transactions','delivery_request',d.id,auth.uid());
end;
$$;
revoke all on function public.confirm_delivery_received(uuid) from public,anon;
grant execute on function public.confirm_delivery_received(uuid) to authenticated;

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='delivery_tracking_events') then
    alter publication supabase_realtime add table public.delivery_tracking_events;
  end if;
end;
$$;

comment on table public.delivery_tracking_events is 'Append-only operational timeline for manually coordinated deliveries; visible only to transaction participants and admins.';
