-- Correct optional delivery workflow: buyer accepts and pays the platform fee;
-- seller independently confirms package readiness according to the sale arrangement.
-- Product payment terms remain exclusively between buyer and seller.

alter table public.delivery_requests
  add column if not exists seller_package_ready_at timestamptz,
  add column if not exists seller_package_ready_by uuid references auth.users(id) on delete set null,
  add column if not exists seller_package_ready_note text not null default '',
  add column if not exists route_distance_km numeric(8,2),
  add column if not exists quote_base_fee_kes integer,
  add column if not exists quote_distance_fee_kes integer,
  add column if not exists quote_adjustment_kes integer,
  add column if not exists quote_minimum_fare_kes integer,
  add column if not exists quote_pricing_version integer;

alter table public.delivery_requests drop constraint if exists delivery_requests_status_check;
alter table public.delivery_requests add constraint delivery_requests_status_check
  check (status in ('requested','awaiting_quote','quote_offered','quote_declined','awaiting_payment','awaiting_seller_ready','ready_for_assignment','rider_assigned','picked_up','in_transit','delivered','cancelled','issue'));

-- Older paid requests reached this state without an explicit seller readiness step.
-- Move them back to the seller confirmation stage instead of treating payment as release consent.
update public.delivery_requests set status='awaiting_seller_ready'
where status='ready_for_assignment' and delivery_payment_status='paid'
  and seller_package_ready_at is null;

create table if not exists public.delivery_pricing_settings (
  singleton boolean primary key default true check (singleton),
  base_fee_kes integer not null default 0 check (base_fee_kes >= 0),
  rate_per_km_kes numeric(10,2) not null default 0 check (rate_per_km_kes >= 0),
  minimum_fare_kes integer not null default 0 check (minimum_fare_kes >= 0),
  version integer not null default 1 check (version > 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.delivery_pricing_settings(singleton) values(true) on conflict(singleton) do nothing;
alter table public.delivery_pricing_settings enable row level security;
revoke all on public.delivery_pricing_settings from anon,authenticated;
grant select on public.delivery_pricing_settings to authenticated;
drop policy if exists "Admins can view delivery pricing" on public.delivery_pricing_settings;
create policy "Admins can view delivery pricing" on public.delivery_pricing_settings
  for select to authenticated using (public.is_app_admin());

create or replace function public.admin_update_delivery_pricing(
  p_base_fee_kes integer, p_rate_per_km_kes numeric, p_minimum_fare_kes integer
) returns integer language plpgsql security definer set search_path = '' as $$
declare next_version integer;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if p_base_fee_kes < 0 or p_base_fee_kes > 100000
     or p_rate_per_km_kes < 0 or p_rate_per_km_kes > 10000
     or p_minimum_fare_kes < 0 or p_minimum_fare_kes > 100000 then
    raise exception 'Enter valid non-negative pricing values.';
  end if;
  if p_base_fee_kes=0 and p_rate_per_km_kes=0 and p_minimum_fare_kes=0 then
    raise exception 'Configure at least one non-zero pricing value.';
  end if;
  update public.delivery_pricing_settings
    set base_fee_kes=p_base_fee_kes, rate_per_km_kes=p_rate_per_km_kes,
        minimum_fare_kes=p_minimum_fare_kes, version=version+1,
        updated_by=auth.uid(), updated_at=now()
    where singleton returning version into next_version;
  return next_version;
end;
$$;
revoke all on function public.admin_update_delivery_pricing(integer,numeric,integer) from public,anon;
grant execute on function public.admin_update_delivery_pricing(integer,numeric,integer) to authenticated;

create or replace function public.admin_quote_delivery_calculated(
  p_delivery_request_id uuid, p_road_distance_km numeric,
  p_adjustment_kes integer default 0, p_quote_note text default ''
) returns integer language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
  pricing public.delivery_pricing_settings%rowtype; distance_km numeric(8,2); distance_fee integer; final_fee integer;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if p_road_distance_km is null or p_road_distance_km <= 0 or p_road_distance_km > 500 then
    raise exception 'Enter a valid verified road distance in kilometres.';
  end if;
  distance_km := round(p_road_distance_km,2);
  if distance_km <= 0 then raise exception 'Road distance must be at least 0.01 km.'; end if;
  if p_adjustment_kes is null or p_adjustment_kes < -100000 or p_adjustment_kes > 100000 then
    raise exception 'Enter a valid adjustment amount.';
  end if;
  if char_length(coalesce(p_quote_note,'')) > 500 then raise exception 'Quote note must be 500 characters or fewer.'; end if;
  if p_adjustment_kes<>0 and char_length(trim(coalesce(p_quote_note,'')))<5 then
    raise exception 'Explain any positive or negative quote adjustment in the note.';
  end if;
  select * into pricing from public.delivery_pricing_settings where singleton;
  if not found or (pricing.base_fee_kes=0 and pricing.rate_per_km_kes=0 and pricing.minimum_fare_kes=0) then
    raise exception 'Configure the delivery pricing tariff before issuing quotes.';
  end if;
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or d.status not in ('awaiting_quote','quote_offered') then raise exception 'This delivery is not ready for a quote.'; end if;
  if not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='pickup')
     or not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='dropoff') then
    raise exception 'Both pickup and delivery locations are required before quoting.';
  end if;
  distance_fee := ceil(distance_km * pricing.rate_per_km_kes)::integer;
  final_fee := greatest(pricing.minimum_fare_kes, pricing.base_fee_kes + distance_fee + p_adjustment_kes);
  if final_fee < 1 or final_fee > 100000 then raise exception 'Calculated delivery fee is outside the permitted range.'; end if;
  update public.delivery_requests set status='quote_offered',quote_kes=final_fee,quote_payer='buyer',
    quote_note=trim(coalesce(p_quote_note,'')),quoted_by=auth.uid(),quoted_at=now(),
    buyer_quote_accepted_at=null,seller_quote_accepted_at=null,
    seller_package_ready_at=null,seller_package_ready_by=null,seller_package_ready_note='',
    delivery_payment_status='unpaid',delivery_payment_reference=null,delivery_payment_paid_at=null,
    route_distance_km=distance_km,quote_base_fee_kes=pricing.base_fee_kes,
    quote_distance_fee_kes=distance_fee,quote_adjustment_kes=p_adjustment_kes,
    quote_minimum_fare_kes=pricing.minimum_fare_kes,quote_pricing_version=pricing.version
  where id=d.id;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(d.buyer_id,'system','Your delivery quote is ready',
    'EduSoko has prepared a delivery quote of KSh '||final_fee::text||'. Review it in this transaction and accept or decline. Only you decide whether to proceed.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Delivery quote sent to buyer',
    'EduSoko has sent the delivery quote to the buyer. You do not need to accept or pay the quote. Continue your existing sale arrangement with the buyer.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  return final_fee;
end;
$$;
revoke all on function public.admin_quote_delivery_calculated(uuid,numeric,integer,text) from public,anon;
grant execute on function public.admin_quote_delivery_calculated(uuid,numeric,integer,text) to authenticated;

create or replace function public.respond_to_delivery_quote(p_delivery_request_id uuid,p_accept boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or auth.uid() <> d.buyer_id then raise exception 'Only the buyer can respond to the delivery quote.'; end if;
  if d.status <> 'quote_offered' then raise exception 'There is no delivery quote awaiting a response.'; end if;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  if not p_accept then
    update public.delivery_requests set status='quote_declined' where id=d.id;
    perform public.create_notification(d.seller_id,'system','Buyer declined delivery quote',
      'The buyer declined the optional delivery quote. Continue arranging self-collection or another handover directly.',
      '/account/transactions/'||t.id::text,'delivery_request',d.id,d.buyer_id);
    return 'declined';
  end if;
  update public.delivery_requests set buyer_quote_accepted_at=coalesce(buyer_quote_accepted_at,now()),
    status='awaiting_payment' where id=d.id returning * into d;
  perform public.create_notification(d.seller_id,'system','Buyer accepted delivery quote',
    'The buyer accepted the transport quote. Please continue your existing arrangement with the buyer for the item payment and handover. Mark the package ready only when it is actually prepared and available for collection. The buyer''s delivery-fee payment does not authorise release of the item.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,d.buyer_id);
  perform public.create_notification(d.buyer_id,'system','Delivery quote accepted',
    'You accepted the delivery quote. Complete the delivery-fee payment when ready. The seller must separately confirm the package is ready before rider assignment.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  return 'awaiting_payment';
end;
$$;
revoke all on function public.respond_to_delivery_quote(uuid,boolean) from public,anon;
grant execute on function public.respond_to_delivery_quote(uuid,boolean) to authenticated;

create or replace function public.seller_mark_delivery_package_ready(
  p_delivery_request_id uuid, p_note text default ''
) returns text language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
  next_status text;
begin
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or auth.uid() <> d.seller_id then raise exception 'Only the seller can confirm package readiness.'; end if;
  if d.buyer_quote_accepted_at is null or d.status not in ('awaiting_payment','awaiting_seller_ready') then
    raise exception 'The buyer must accept the delivery quote before package readiness can be confirmed.';
  end if;
  if char_length(coalesce(p_note,'')) > 500 then raise exception 'Readiness note must be 500 characters or fewer.'; end if;
  next_status := case when d.delivery_payment_status='paid' then 'ready_for_assignment' else 'awaiting_payment' end;
  update public.delivery_requests set seller_package_ready_at=coalesce(seller_package_ready_at,now()),
    seller_package_ready_by=auth.uid(),seller_package_ready_note=trim(coalesce(p_note,'')),
    status=next_status where id=d.id returning * into d;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(d.buyer_id,'system','Seller confirmed package readiness',
    'The seller confirmed that the package is prepared and available for collection. This is separate from the item payment arrangement between you and the seller.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  if d.delivery_payment_status='paid' then
    perform public.create_notification(d.buyer_id,'system','Delivery ready for rider assignment',
      'The delivery fee is verified and the seller has confirmed package readiness. EduSoko operations can now assign a rider.',
      '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
    perform public.create_notification(d.seller_id,'system','Delivery ready for rider assignment',
      'The delivery fee is verified and your package readiness is confirmed. EduSoko operations can now assign a rider.',
      '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  end if;
  return next_status;
end;
$$;
revoke all on function public.seller_mark_delivery_package_ready(uuid,text) from public,anon;
grant execute on function public.seller_mark_delivery_package_ready(uuid,text) to authenticated;

-- Payment confirmation is idempotent and only releases the transport workflow
-- when the seller has independently confirmed the package is ready.
create or replace function public.confirm_paystack_platform_payment(
  p_reference text, p_amount_subunits integer, p_currency text
) returns text language plpgsql security definer set search_path = '' as $$
declare a public.platform_payment_attempts%rowtype; d public.delivery_requests%rowtype; updated_count integer;
begin
  if auth.role() <> 'service_role' then raise exception 'Payment confirmation is restricted to the payment server.'; end if;
  select * into a from public.platform_payment_attempts where reference=p_reference for update;
  if not found then raise exception 'Payment reference not found.'; end if;
  if p_currency <> 'KES' or p_amount_subunits <> a.amount_kes * 100 then
    raise exception 'Verified Paystack amount or currency does not match the expected payment.';
  end if;
  if a.status='paid' then return 'already_paid'; end if;
  if a.status not in ('pending','initiated') then raise exception 'This payment attempt is no longer payable.'; end if;
  if a.purpose='connection_fee' then
    update public.connection_fee_payments set status='paid',provider='paystack',paystack_reference=a.reference,
      result_code='0',result_description='Paystack charge.success verified',paid_at=now(),updated_at=now()
    where id=a.connection_fee_payment_id and status in ('pending','initiated');
    get diagnostics updated_count = row_count;
    if updated_count=0 and not exists(select 1 from public.connection_fee_payments where id=a.connection_fee_payment_id and status='paid') then
      raise exception 'Connection fee payment record could not be confirmed.';
    end if;
  else
    select * into d from public.delivery_requests where id=a.delivery_request_id for update;
    if not found or d.buyer_id<>a.payer_id or d.quote_kes<>a.amount_kes
       or d.buyer_quote_accepted_at is null or d.status not in ('awaiting_payment','awaiting_seller_ready') then
      if not found or d.delivery_payment_status<>'paid' or d.delivery_payment_reference is distinct from a.reference then
        raise exception 'Delivery is no longer awaiting this payment.';
      end if;
    else
      update public.delivery_requests set delivery_payment_status='paid',delivery_payment_reference=a.reference,
        delivery_payment_paid_at=now(),
        status=case when seller_package_ready_at is not null then 'ready_for_assignment' else 'awaiting_seller_ready' end,
        updated_at=now() where id=d.id;
      perform public.create_notification(d.seller_id,'system','Buyer paid delivery fee',
        case when d.seller_package_ready_at is not null
          then 'The buyer''s EduSoko delivery fee is verified and you have already confirmed package readiness. EduSoko operations can now assign a rider. Your item-payment arrangement with the buyer remains separate.'
          else 'The buyer''s EduSoko delivery fee has been verified. This does not determine whether the item has been paid for or authorise package release. Follow your agreed sale arrangement and mark the package ready only when it is actually prepared.' end,
        '/account/transactions/'||d.transaction_id::text,'delivery_request',d.id,a.payer_id);
      perform public.create_notification(d.buyer_id,'system','Delivery fee received',
        case when d.seller_package_ready_at is not null
          then 'Your delivery fee is verified and the seller has confirmed package readiness. EduSoko operations can now assign a rider.'
          else 'Your delivery fee is verified. The seller must separately confirm that the package is ready before rider assignment.' end,
        '/account/transactions/'||d.transaction_id::text,'delivery_request',d.id,a.payer_id);
    end if;
  end if;
  update public.platform_payment_attempts set status='paid',paid_at=now(),updated_at=now(),
    provider_message='Paystack charge.success verified' where id=a.id;
  return 'paid';
end;
$$;
revoke all on function public.confirm_paystack_platform_payment(text,integer,text) from public,anon,authenticated;
grant execute on function public.confirm_paystack_platform_payment(text,integer,text) to service_role;

create or replace function public.admin_assign_delivery_to_rider(
  p_delivery_request_id uuid, p_rider_user_id uuid, p_note text default ''
) returns text language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; r public.rider_profiles%rowtype; code text;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if char_length(coalesce(p_note,'')) > 500 then raise exception 'Update note must be 500 characters or fewer.'; end if;
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found then raise exception 'Delivery request not found.'; end if;
  if d.status<>'ready_for_assignment' or d.delivery_payment_status<>'paid' or d.seller_package_ready_at is null then
    raise exception 'Verified buyer delivery payment and seller package readiness are both required before rider assignment.';
  end if;
  select * into r from public.rider_profiles where user_id=p_rider_user_id and status='active';
  if not found then raise exception 'Choose an active registered rider.'; end if;
  code:=coalesce(d.tracking_code,'ES-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)));
  update public.delivery_requests set status='rider_assigned',rider_user_id=r.user_id,rider_name=r.full_name,
    rider_phone=r.phone,rider_vehicle=concat_ws(' · ',r.vehicle_type,nullif(r.vehicle_registration,'')),
    tracking_code=code,rider_assigned_at=coalesce(rider_assigned_at,now()),delivery_issue_note=null where id=d.id;
  insert into public.delivery_tracking_events(delivery_request_id,status,note,created_by)
  values(d.id,'rider_assigned',trim(coalesce(p_note,'')),auth.uid());
  perform public.create_notification(d.buyer_id,'system','Rider assigned',
    'An approved EduSoko rider has been assigned to your package. Tracking code: '||code,
    '/account/deliveries','delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Rider assigned',
    'An approved EduSoko rider has been assigned. Please release the package to the rider according to your agreed arrangement with the buyer.',
    '/account/deliveries','delivery_request',d.id,auth.uid());
  perform public.create_notification(r.user_id,'system','New delivery assigned',
    'You have been assigned a package delivery. Open your rider dashboard for the route and instructions.',
    '/rider/dashboard','delivery_request',d.id,auth.uid());
  return code;
end;
$$;
revoke all on function public.admin_assign_delivery_to_rider(uuid,uuid,text) from public,anon;
grant execute on function public.admin_assign_delivery_to_rider(uuid,uuid,text) to authenticated;

create or replace function public.guard_delivery_progress_requires_payment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status='rider_assigned'
     and (new.delivery_payment_status<>'paid' or new.seller_package_ready_at is null) then
    raise exception 'Verified buyer delivery payment and seller package readiness are required before rider assignment.';
  end if;
  if new.status in ('picked_up','in_transit','delivered') and new.delivery_payment_status<>'paid' then
    raise exception 'The buyer delivery fee must be verified before package tracking can proceed.';
  end if;
  return new;
end;
$$;
drop trigger if exists delivery_requires_paid_fee on public.delivery_requests;
create trigger delivery_requires_paid_fee before update of status on public.delivery_requests
for each row execute function public.guard_delivery_progress_requires_payment();

comment on column public.delivery_requests.seller_package_ready_at is
  'Seller-only readiness confirmation. Independent of the buyer paying EduSoko delivery fees and independent of the item payment arrangement.';
comment on table public.delivery_pricing_settings is
  'Versioned configurable delivery quote tariff. Admins set rates; every quote stores its calculation inputs.';


-- Delivery can be requested regardless of whether the item has been paid.
-- Item payment timing is the private agreement between buyer and seller.
create or replace function public.request_transaction_delivery(
  p_transaction_id uuid, p_dropoff_address text, p_dropoff_landmark text default '',
  p_latitude double precision default null, p_longitude double precision default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare t public.marketplace_transactions%rowtype; delivery_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  select * into t from public.marketplace_transactions where id=p_transaction_id for update;
  if not found or t.buyer_id<>auth.uid() then raise exception 'Only the buyer can request delivery.'; end if;
  if t.status in ('completed','cancelled','disputed') then raise exception 'Delivery cannot be requested for this transaction.'; end if;
  if not exists(select 1 from public.connection_fee_payments p
    where p.conversation_id=t.conversation_id and p.buyer_id=t.buyer_id and p.status='paid') then
    raise exception 'Pay the KSh 50 connection fee before sharing a delivery location.';
  end if;
  if char_length(trim(coalesce(p_dropoff_address,'')))<4 or char_length(trim(p_dropoff_address))>240 then
    raise exception 'Enter a clear delivery destination.';
  end if;
  if char_length(coalesce(p_dropoff_landmark,''))>240 then raise exception 'Landmark must be 240 characters or fewer.'; end if;
  if (p_latitude is null)<>(p_longitude is null) then raise exception 'Provide both map coordinates or leave both blank.'; end if;
  insert into public.delivery_requests(transaction_id,buyer_id,seller_id,status)
  values(t.id,t.buyer_id,t.seller_id,'requested')
  on conflict(transaction_id) do update set updated_at=now()
  where public.delivery_requests.status in ('requested','awaiting_quote','quote_declined')
  returning id into delivery_id;
  if delivery_id is null then raise exception 'A delivery request already exists and can no longer be changed.'; end if;
  update public.delivery_requests set status='requested',quote_kes=null,quote_note='',quoted_by=null,quoted_at=null,
    buyer_quote_accepted_at=null,seller_quote_accepted_at=null,seller_package_ready_at=null,
    seller_package_ready_by=null,seller_package_ready_note='',delivery_payment_status='unpaid',
    delivery_payment_reference=null,delivery_payment_paid_at=null,route_distance_km=null,
    quote_base_fee_kes=null,quote_distance_fee_kes=null,quote_adjustment_kes=null,
    quote_minimum_fare_kes=null,quote_pricing_version=null
  where id=delivery_id;
  insert into public.delivery_locations(delivery_request_id,location_type,address_label,landmark,latitude,longitude,created_by)
  values(delivery_id,'dropoff',trim(p_dropoff_address),trim(coalesce(p_dropoff_landmark,'')),p_latitude,p_longitude,auth.uid())
  on conflict(delivery_request_id,location_type) do update set address_label=excluded.address_label,
    landmark=excluded.landmark,latitude=excluded.latitude,longitude=excluded.longitude,created_by=excluded.created_by;
  perform public.create_notification(t.seller_id,'system','Delivery requested',
    'The buyer requested optional motorcycle delivery. Add the pickup location. The timing and method of item payment remain between you and the buyer.',
    '/account/transactions/'||t.id::text,'delivery_request',delivery_id,t.buyer_id);
  return delivery_id;
end;
$$;
revoke all on function public.request_transaction_delivery(uuid,text,text,double precision,double precision) from public,anon;
grant execute on function public.request_transaction_delivery(uuid,text,text,double precision,double precision) to authenticated;


-- Retire the legacy manual-amount quote RPC so all new quotes use the tariff engine.
create or replace function public.admin_quote_delivery(
  p_delivery_request_id uuid, p_quote_kes integer, p_quote_payer text, p_quote_note text default ''
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  raise exception 'Manual quote amounts are retired. Use the calculated delivery quote workflow.';
end;
$$;
revoke all on function public.admin_quote_delivery(uuid,integer,text,text) from public,anon;
grant execute on function public.admin_quote_delivery(uuid,integer,text,text) to authenticated;
