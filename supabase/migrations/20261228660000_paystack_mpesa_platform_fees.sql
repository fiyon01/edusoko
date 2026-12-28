-- Paystack M-PESA for EduSoko's KSh 50 connection fee and optional delivery fee.
-- Product purchase payments remain direct between buyers and sellers.

alter table public.connection_fee_payments
  drop constraint if exists connection_fee_payments_provider_check;
alter table public.connection_fee_payments
  add constraint connection_fee_payments_provider_check check (provider in ('mpesa','paystack'));
alter table public.connection_fee_payments
  add column if not exists paystack_reference text;
create unique index if not exists connection_fee_payments_paystack_reference_uidx
  on public.connection_fee_payments(paystack_reference) where paystack_reference is not null;

alter table public.delivery_requests
  add column if not exists delivery_payment_status text not null default 'unpaid'
    check (delivery_payment_status in ('unpaid','pending','paid','failed')),
  add column if not exists delivery_payment_reference text,
  add column if not exists delivery_payment_paid_at timestamptz;
create unique index if not exists delivery_requests_delivery_payment_reference_uidx
  on public.delivery_requests(delivery_payment_reference) where delivery_payment_reference is not null;

alter table public.delivery_requests drop constraint if exists delivery_requests_status_check;
alter table public.delivery_requests add constraint delivery_requests_status_check
  check (status in ('requested','awaiting_quote','quote_offered','quote_declined','awaiting_payment','ready_for_assignment','rider_assigned','picked_up','in_transit','delivered','cancelled','issue'));

-- Existing fully accepted quotes must also pass through buyer payment before assignment.
update public.delivery_requests
set status='awaiting_payment'
where status='ready_for_assignment' and delivery_payment_status='unpaid'
  and buyer_quote_accepted_at is not null and seller_quote_accepted_at is not null;

create table if not exists public.platform_payment_attempts (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('connection_fee','delivery_fee')),
  connection_fee_payment_id uuid references public.connection_fee_payments(id) on delete restrict,
  delivery_request_id uuid references public.delivery_requests(id) on delete restrict,
  payer_id uuid not null references auth.users(id) on delete restrict,
  amount_kes integer not null check (amount_kes > 0),
  currency text not null default 'KES' check (currency = 'KES'),
  phone_number text not null check (phone_number ~ '^254[17][0-9]{8}$'),
  provider text not null default 'paystack' check (provider = 'paystack'),
  reference text not null unique,
  status text not null default 'pending' check (status in ('pending','initiated','paid','failed')),
  provider_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz,
  constraint platform_payment_attempt_target_check check (
    (purpose='connection_fee' and connection_fee_payment_id is not null and delivery_request_id is null)
    or (purpose='delivery_fee' and delivery_request_id is not null and connection_fee_payment_id is null)
  )
);
create index if not exists platform_payment_attempt_lookup_idx
  on public.platform_payment_attempts(payer_id,purpose,status,created_at desc);
create unique index if not exists platform_payment_one_open_delivery_attempt_uidx
  on public.platform_payment_attempts(delivery_request_id)
  where purpose='delivery_fee' and status in ('pending','initiated');
alter table public.platform_payment_attempts enable row level security;
revoke all on public.platform_payment_attempts from anon,authenticated;
grant all on public.platform_payment_attempts to service_role;

-- Paystack webhooks are the only path that can confirm a payment.
create or replace function public.confirm_paystack_platform_payment(
  p_reference text,
  p_amount_subunits integer,
  p_currency text
)
returns text language plpgsql security definer set search_path = '' as $$
declare a public.platform_payment_attempts%rowtype; updated_count integer;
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
    update public.connection_fee_payments
      set status='paid',provider='paystack',paystack_reference=a.reference,
          result_code='0',result_description='Paystack charge.success verified',
          paid_at=now(),updated_at=now()
      where id=a.connection_fee_payment_id and status in ('pending','initiated');
    get diagnostics updated_count = row_count;
    if updated_count=0 and not exists(select 1 from public.connection_fee_payments where id=a.connection_fee_payment_id and status='paid') then
      raise exception 'Connection fee payment record could not be confirmed.';
    end if;
  else
    update public.delivery_requests
      set delivery_payment_status='paid',delivery_payment_reference=a.reference,
          delivery_payment_paid_at=now(),status='ready_for_assignment',updated_at=now()
      where id=a.delivery_request_id and status='awaiting_payment'
        and quote_kes=a.amount_kes and buyer_quote_accepted_at is not null
        and seller_quote_accepted_at is not null
        and buyer_id=a.payer_id;
    get diagnostics updated_count = row_count;
    if updated_count=0 and not exists(
      select 1 from public.delivery_requests
      where id=a.delivery_request_id and delivery_payment_status='paid'
        and delivery_payment_reference=a.reference and status='ready_for_assignment'
    ) then raise exception 'Delivery is no longer awaiting this payment.'; end if;
  end if;

  update public.platform_payment_attempts
    set status='paid',paid_at=now(),updated_at=now(),provider_message='Paystack charge.success verified'
    where id=a.id;
  return 'paid';
end;
$$;
revoke all on function public.confirm_paystack_platform_payment(text,integer,text) from public,anon,authenticated;
grant execute on function public.confirm_paystack_platform_payment(text,integer,text) to service_role;

-- Delivery is always buyer-paid. A quote cannot nominate the seller as payer.
create or replace function public.admin_quote_delivery(
  p_delivery_request_id uuid, p_quote_kes integer, p_quote_payer text, p_quote_note text default ''
)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if p_quote_kes is null or p_quote_kes < 1 or p_quote_kes > 100000 then raise exception 'Enter a valid delivery quote.'; end if;
  if p_quote_payer <> 'buyer' then raise exception 'The buyer is responsible for paying the delivery fee.'; end if;
  if char_length(coalesce(p_quote_note,'')) > 500 then raise exception 'Quote note must be 500 characters or fewer.'; end if;
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or d.status not in ('awaiting_quote','quote_offered') then raise exception 'This delivery is not ready for a quote.'; end if;
  if not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='pickup')
     or not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='dropoff') then
    raise exception 'Both pickup and delivery locations are required before quoting.';
  end if;
  update public.delivery_requests set status='quote_offered',quote_kes=p_quote_kes,quote_payer='buyer',
    quote_note=trim(coalesce(p_quote_note,'')),quoted_by=auth.uid(),quoted_at=now(),
    buyer_quote_accepted_at=null,seller_quote_accepted_at=null,
    delivery_payment_status='unpaid',delivery_payment_reference=null,delivery_payment_paid_at=null
  where id=d.id;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(d.buyer_id,'system','Delivery quote ready',
    'EduSoko quoted KSh '||p_quote_kes::text||' for optional delivery. You pay the delivery fee after both participants accept.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Delivery quote ready',
    'EduSoko quoted KSh '||p_quote_kes::text||' for optional delivery. The buyer pays the delivery fee after both participants accept.',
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
  if auth.uid()=d.buyer_id then
    update public.delivery_requests set buyer_quote_accepted_at=coalesce(buyer_quote_accepted_at,now()) where id=d.id returning * into d;
  else
    update public.delivery_requests set seller_quote_accepted_at=coalesce(seller_quote_accepted_at,now()) where id=d.id returning * into d;
  end if;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  if d.buyer_quote_accepted_at is not null and d.seller_quote_accepted_at is not null then
    update public.delivery_requests set status='awaiting_payment' where id=d.id;
    perform public.create_notification(d.buyer_id,'system','Delivery fee payment required',
      'Both participants accepted the KSh '||d.quote_kes::text||' delivery quote. Pay the delivery fee by M-Pesa to allow rider assignment.',
      '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
    perform public.create_notification(d.seller_id,'system','Awaiting buyer delivery payment',
      'Both participants accepted the delivery quote. The buyer must pay before EduSoko can assign a rider.',
      '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
    return 'awaiting_payment';
  end if;
  perform public.create_notification(case when auth.uid()=d.buyer_id then d.seller_id else d.buyer_id end,
    'system','Delivery quote accepted','The other participant accepted the delivery quote. Your response is still required.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  return 'accepted';
end;
$$;
revoke all on function public.respond_to_delivery_quote(uuid,boolean) from public,anon;
grant execute on function public.respond_to_delivery_quote(uuid,boolean) to authenticated;

-- A rider can never be assigned before the buyer's delivery fee is verified.
create or replace function public.admin_assign_delivery_to_rider(
  p_delivery_request_id uuid, p_rider_user_id uuid, p_note text default ''
)
returns text language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype; r public.rider_profiles%rowtype; code text;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if char_length(coalesce(p_note,'')) > 500 then raise exception 'Update note must be 500 characters or fewer.'; end if;
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found then raise exception 'Delivery request not found.'; end if;
  if d.status not in ('ready_for_assignment','rider_assigned') or d.delivery_payment_status <> 'paid' then
    raise exception 'The buyer must complete the delivery fee payment before rider assignment.';
  end if;
  select * into r from public.rider_profiles where user_id=p_rider_user_id and status='active';
  if not found then raise exception 'Choose an active registered rider.'; end if;
  code:=coalesce(d.tracking_code,'ES-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)));
  update public.delivery_requests set status='rider_assigned',rider_user_id=r.user_id,rider_name=r.full_name,
    rider_phone=r.phone,rider_vehicle=concat_ws(' · ',r.vehicle_type,nullif(r.vehicle_registration,'')),
    tracking_code=code,rider_assigned_at=coalesce(rider_assigned_at,now()),delivery_issue_note=null
  where id=d.id;
  insert into public.delivery_tracking_events(delivery_request_id,status,note,created_by)
  values(d.id,'rider_assigned',trim(coalesce(p_note,'')),auth.uid());
  perform public.create_notification(d.buyer_id,'system','Rider assigned',
    'An approved EduSoko rider has been assigned to your package. Tracking code: '||code,
    '/account/deliveries','delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Rider assigned',
    'An approved EduSoko rider has been assigned to this delivery.',
    '/account/deliveries','delivery_request',d.id,auth.uid());
  perform public.create_notification(r.user_id,'system','New delivery assigned',
    'You have been assigned a package delivery. Open your rider dashboard for the route and instructions.',
    '/rider/dashboard','delivery_request',d.id,auth.uid());
  return code;
end;
$$;
revoke all on function public.admin_assign_delivery_to_rider(uuid,uuid,text) from public,anon;
grant execute on function public.admin_assign_delivery_to_rider(uuid,uuid,text) to authenticated;

-- Backstop against any other admin/rider code attempting to progress an unpaid delivery.
create or replace function public.guard_delivery_progress_requires_payment()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status in ('rider_assigned','picked_up','in_transit','delivered')
     and new.delivery_payment_status <> 'paid' then
    raise exception 'The buyer must pay the delivery fee before delivery can proceed.';
  end if;
  return new;
end;
$$;
drop trigger if exists delivery_requires_paid_fee on public.delivery_requests;
create trigger delivery_requires_paid_fee
before update of status on public.delivery_requests
for each row execute function public.guard_delivery_progress_requires_payment();

-- Do not allow cancellation while a live M-Pesa request may still settle.
create or replace function public.cancel_delivery_request(p_delivery_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $cancel$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or auth.uid() not in (d.buyer_id,d.seller_id) then raise exception 'Delivery request not found.'; end if;
  if d.status in ('ready_for_assignment','cancelled','issue')
     or d.delivery_payment_status in ('pending','paid') then
    raise exception 'This delivery has a payment in progress or has been paid. Contact EduSoko support before changing it.';
  end if;
  update public.delivery_requests set status='cancelled' where id=d.id;
  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(case when auth.uid()=d.buyer_id then d.seller_id else d.buyer_id end,
    'system','Delivery request cancelled','The optional delivery request was cancelled. Self-collection remains available.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
end;
$cancel$;
revoke all on function public.cancel_delivery_request(uuid) from public,anon;
grant execute on function public.cancel_delivery_request(uuid) to authenticated;

comment on table public.platform_payment_attempts is
  'Paystack M-Pesa ledger for EduSoko platform fees only: KSh 50 connection unlocks and optional delivery fees. Never product purchase money.';
comment on column public.delivery_requests.delivery_payment_status is
  'Buyer-paid Paystack M-Pesa delivery fee state. Rider assignment is blocked until paid.';
