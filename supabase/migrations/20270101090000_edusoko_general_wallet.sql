-- General EduSoko Wallet: deposited cash is separate from reusable connection credits.
-- Only verified Paystack deposits credit cash. Service debits are atomic and never overdraw.

create table if not exists public.wallet_accounts (
  user_id uuid primary key references auth.users(id) on delete restrict,
  balance_kes integer not null default 0 check (balance_kes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.wallet_accounts enable row level security;
revoke all on public.wallet_accounts from anon, authenticated;
grant select on public.wallet_accounts to authenticated;
drop policy if exists "Users can view own EduSoko wallet" on public.wallet_accounts;
create policy "Users can view own EduSoko wallet" on public.wallet_accounts
  for select to authenticated using (user_id = auth.uid() or public.is_app_admin());

create table if not exists public.wallet_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  entry_type text not null check (entry_type in ('deposit','service_payment','refund','adjustment')),
  direction text not null check (direction in ('credit','debit')),
  amount_kes integer not null check (amount_kes > 0),
  balance_after_kes integer not null check (balance_after_kes >= 0),
  reference text not null unique,
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists wallet_ledger_user_created_idx
  on public.wallet_ledger(user_id, created_at desc);
alter table public.wallet_ledger enable row level security;
revoke all on public.wallet_ledger from anon, authenticated;
grant select on public.wallet_ledger to authenticated;
drop policy if exists "Users can view own wallet ledger" on public.wallet_ledger;
create policy "Users can view own wallet ledger" on public.wallet_ledger
  for select to authenticated using (user_id = auth.uid() or public.is_app_admin());

-- Wallet deposits are Paystack payment attempts with no service target.
alter table public.platform_payment_attempts
  drop constraint if exists platform_payment_attempts_purpose_check;
alter table public.platform_payment_attempts
  add constraint platform_payment_attempts_purpose_check
  check (purpose in ('connection_fee','delivery_fee','wallet_deposit'));
alter table public.platform_payment_attempts alter column phone_number drop not null;
alter table public.platform_payment_attempts
  drop constraint if exists platform_payment_attempt_target_check;
alter table public.platform_payment_attempts
  add constraint platform_payment_attempt_target_check check (
    (purpose='connection_fee' and connection_fee_payment_id is not null and delivery_request_id is null)
    or (purpose='delivery_fee' and delivery_request_id is not null and connection_fee_payment_id is null)
    or (purpose='wallet_deposit' and connection_fee_payment_id is null and delivery_request_id is null)
  );
alter table public.connection_fee_payments
  drop constraint if exists connection_fee_payments_provider_check;
alter table public.connection_fee_payments
  add constraint connection_fee_payments_provider_check check (provider in ('mpesa','paystack','wallet'));

-- One participant can have only one active or settled fee per conversation,
-- including when wallet and direct M-Pesa requests race.
drop index if exists public.connection_fee_one_paid_per_payer_conversation;
drop index if exists public.connection_fee_one_open_attempt_per_payer_conversation;
update public.connection_fee_payments pending
  set status='failed',result_description='Superseded by an already confirmed connection payment.',updated_at=now()
  where pending.status in ('pending','initiated') and exists (
    select 1 from public.connection_fee_payments paid
    where paid.payer_id=pending.payer_id and paid.conversation_id=pending.conversation_id and paid.status='paid'
  );
create unique index if not exists connection_fee_one_active_or_paid_per_payer_conversation
  on public.connection_fee_payments(payer_id,conversation_id)
  where status in ('pending','initiated','paid');

-- Keep Paystack confirmation server-only. Wallet deposits are credited exactly once
-- in the same transaction that marks the verified attempt paid.
create or replace function public.confirm_paystack_platform_payment(
  p_reference text, p_amount_subunits integer, p_currency text
) returns text language plpgsql security definer set search_path = '' as $$
declare
  a public.platform_payment_attempts%rowtype;
  d public.delivery_requests%rowtype;
  updated_count integer;
  next_balance integer;
begin
  if auth.role() <> 'service_role' then
    raise exception 'Payment confirmation is restricted to the payment server.';
  end if;
  select * into a from public.platform_payment_attempts where reference=p_reference for update;
  if not found then raise exception 'Payment reference not found.'; end if;
  if p_currency <> 'KES' or p_amount_subunits <> a.amount_kes * 100 then
    raise exception 'Verified Paystack amount or currency does not match the expected payment.';
  end if;
  if a.status='paid' then return 'already_paid'; end if;
  if a.status not in ('pending','initiated') then raise exception 'This payment attempt is no longer payable.'; end if;

  if a.purpose='wallet_deposit' then
    insert into public.wallet_accounts(user_id,balance_kes) values(a.payer_id,0)
      on conflict(user_id) do nothing;
    update public.wallet_accounts set balance_kes=balance_kes+a.amount_kes,updated_at=now()
      where user_id=a.payer_id returning balance_kes into next_balance;
    insert into public.wallet_ledger(user_id,entry_type,direction,amount_kes,balance_after_kes,reference,description,metadata)
      values(a.payer_id,'deposit','credit',a.amount_kes,next_balance,'deposit:'||a.reference,
        'EduSoko Wallet deposit via Paystack M-Pesa',jsonb_build_object('paystack_reference',a.reference));
  elsif a.purpose='connection_fee' then
    update public.connection_fee_payments
      set status='paid',provider='paystack',paystack_reference=a.reference,
          result_code='0',result_description='Paystack charge.success verified',
          paid_at=now(),updated_at=now()
      where id=a.connection_fee_payment_id and status in ('pending','initiated');
    get diagnostics updated_count = row_count;
    if updated_count=0 and not exists(select 1 from public.connection_fee_payments where id=a.connection_fee_payment_id and status='paid') then
      raise exception 'Connection fee payment record could not be confirmed.';
    end if;
  elsif a.purpose='delivery_fee' then
    update public.delivery_requests
      set delivery_payment_status='paid',delivery_payment_reference=a.reference,
          delivery_payment_paid_at=now(),status=case when seller_package_ready_at is not null then 'ready_for_assignment' else 'awaiting_seller_ready' end,updated_at=now()
      where id=a.delivery_request_id and status in ('awaiting_payment','awaiting_seller_ready')
        and quote_kes=a.amount_kes and buyer_quote_accepted_at is not null and buyer_id=a.payer_id;
    get diagnostics updated_count = row_count;
    if updated_count=0 and not exists(
      select 1 from public.delivery_requests
      where id=a.delivery_request_id and delivery_payment_status='paid'
        and delivery_payment_reference=a.reference
        and status in ('ready_for_assignment','awaiting_seller_ready')
    ) then raise exception 'Delivery is no longer awaiting this payment.'; end if;
    select * into d from public.delivery_requests where id=a.delivery_request_id;
    perform public.create_notification(d.seller_id,'system','Buyer paid delivery fee',
      case when d.seller_package_ready_at is not null
        then 'The buyer''s EduSoko delivery fee is verified and you have already confirmed package readiness. EduSoko operations can now assign a rider. Your item-payment arrangement remains separate.'
        else 'The buyer''s EduSoko delivery fee is verified. This does not authorise package release. Mark the package ready only when it is actually prepared.' end,
      '/account/transactions/'||d.transaction_id::text,'delivery_request',d.id,a.payer_id);
    perform public.create_notification(d.buyer_id,'system','Delivery fee received',
      case when d.seller_package_ready_at is not null
        then 'Your delivery fee is verified and the seller has confirmed package readiness. EduSoko operations can now assign a rider.'
        else 'Your delivery fee is verified. The seller must separately confirm package readiness before rider assignment.' end,
      '/account/transactions/'||d.transaction_id::text,'delivery_request',d.id,a.payer_id);
  end if;

  update public.platform_payment_attempts
    set status='paid',paid_at=now(),updated_at=now(),provider_message='Paystack charge.success verified'
    where id=a.id;
  return 'paid';
end;
$$;
revoke all on function public.confirm_paystack_platform_payment(text,integer,text) from public,anon,authenticated;
grant execute on function public.confirm_paystack_platform_payment(text,integer,text) to service_role;

-- Single atomic service debit. The account row is locked before checking funds,
-- preventing concurrent requests from spending the same balance.
create or replace function public.pay_edu_wallet_service(p_purpose text,p_target_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  amount integer;
  current_balance integer;
  next_balance integer;
  conv public.conversations%rowtype;
  delivery public.delivery_requests%rowtype;
  listing_id uuid;
  fee_id uuid;
  ledger_ref text;
begin
  if actor is null then raise exception 'Sign in is required.'; end if;
  if p_purpose not in ('connection_fee','delivery_fee') then raise exception 'Unsupported wallet service.'; end if;

  insert into public.wallet_accounts(user_id,balance_kes) values(actor,0)
    on conflict(user_id) do nothing;
  select balance_kes into current_balance from public.wallet_accounts
    where user_id=actor for update;

  if p_purpose='connection_fee' then
    perform public.request_connection_unlock(p_target_id);
    select * into conv from public.conversations where id=p_target_id;
    if not found or actor not in (conv.buyer_id,conv.seller_id) then raise exception 'Conversation not found.'; end if;
    if public.conversation_connection_unlocked(conv.id) then
      return jsonb_build_object('status','already_paid','balance_kes',current_balance);
    end if;
    if exists(select 1 from public.connection_fee_payments p
      where p.conversation_id=conv.id and p.payer_id=actor and p.amount_kes=35 and p.status='paid') then
      return jsonb_build_object('status','already_paid','balance_kes',current_balance);
    end if;
    if exists(select 1 from public.connection_fee_payments p
      where p.conversation_id=conv.id and p.payer_id=actor and p.amount_kes=35 and p.status in ('pending','initiated')) then
      return jsonb_build_object('status','payment_pending','balance_kes',current_balance);
    end if;
    -- Preserve the existing reusable-credit rule before spending deposited cash.
    if public.apply_connection_fee_credit(p_target_id) then
      return jsonb_build_object('status','credit_applied','balance_kes',current_balance);
    end if;
    amount:=35;
    if current_balance < amount then
      return jsonb_build_object('status','insufficient','balance_kes',current_balance,'required_kes',amount);
    end if;
    select l.id into listing_id from public.listings l
      where l.listing_type in ('sale','exchange') and
       (l.id=conv.listing_id or exists(select 1 from public.conversation_listings cl where cl.conversation_id=conv.id and cl.listing_id=l.id))
      order by (l.id=conv.listing_id) desc limit 1;
    if listing_id is null then raise exception 'This conversation does not require a connection fee.'; end if;
    insert into public.connection_fee_payments(conversation_id,listing_id,buyer_id,seller_id,payer_id,amount_kes,provider,status,phone_number,paid_at,result_code,result_description)
      values(conv.id,listing_id,conv.buyer_id,conv.seller_id,actor,35,'wallet','paid',null,now(),'WALLET','Paid using EduSoko Wallet')
      returning id into fee_id;
    ledger_ref:='connection:'||fee_id::text;
  else
    select * into delivery from public.delivery_requests where id=p_target_id for update;
    if not found or delivery.buyer_id<>actor then raise exception 'Only the delivery requester can pay this fee.'; end if;
    if delivery.delivery_payment_status='paid' then
      return jsonb_build_object('status','already_paid','balance_kes',current_balance);
    end if;
    if delivery.delivery_payment_status='pending' then
      return jsonb_build_object('status','payment_pending','balance_kes',current_balance);
    end if;
    if delivery.status not in ('awaiting_payment','awaiting_seller_ready') or delivery.quote_kes is null or delivery.buyer_quote_accepted_at is null then
      raise exception 'Both participants must accept the delivery quote before payment.';
    end if;
    amount:=delivery.quote_kes;
    if current_balance < amount then
      return jsonb_build_object('status','insufficient','balance_kes',current_balance,'required_kes',amount);
    end if;
    update public.delivery_requests set delivery_payment_status='paid',
      delivery_payment_reference='WALLET-'||p_target_id::text,
      delivery_payment_paid_at=now(),status=case when seller_package_ready_at is not null then 'ready_for_assignment' else 'awaiting_seller_ready' end,updated_at=now()
      where id=p_target_id returning * into delivery;
    perform public.create_notification(delivery.seller_id,'system','Buyer paid delivery fee',
      case when delivery.seller_package_ready_at is not null
        then 'The buyer paid the delivery fee from EduSoko Wallet and you have confirmed package readiness. EduSoko operations can now assign a rider.'
        else 'The buyer paid the delivery fee from EduSoko Wallet. Confirm package readiness only when the item is actually prepared.' end,
      '/account/transactions/'||delivery.transaction_id::text,'delivery_request',delivery.id,actor);
    perform public.create_notification(delivery.buyer_id,'system','Delivery fee received',
      case when delivery.seller_package_ready_at is not null
        then 'Your delivery fee is paid and the seller confirmed package readiness. EduSoko operations can now assign a rider.'
        else 'Your delivery fee is paid. The seller must separately confirm package readiness before rider assignment.' end,
      '/account/transactions/'||delivery.transaction_id::text,'delivery_request',delivery.id,actor);
    ledger_ref:='delivery:'||p_target_id::text;
  end if;

  update public.wallet_accounts set balance_kes=balance_kes-amount,updated_at=now()
    where user_id=actor returning balance_kes into next_balance;
  insert into public.wallet_ledger(user_id,entry_type,direction,amount_kes,balance_after_kes,reference,description,metadata)
    values(actor,'service_payment','debit',amount,next_balance,ledger_ref,
      case when p_purpose='connection_fee' then 'Connection unlock fee' else 'Motorcycle delivery fee' end,
      jsonb_build_object('purpose',p_purpose,'target_id',p_target_id));
  return jsonb_build_object('status','paid','amount_kes',amount,'balance_kes',next_balance);
end;
$$;
revoke all on function public.pay_edu_wallet_service(text,uuid) from public,anon;
grant execute on function public.pay_edu_wallet_service(text,uuid) to authenticated;

create or replace function public.edu_wallet_balance()
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select balance_kes from public.wallet_accounts where user_id=auth.uid()),0);
$$;
revoke all on function public.edu_wallet_balance() from public,anon;
grant execute on function public.edu_wallet_balance() to authenticated;

comment on table public.wallet_accounts is 'EduSoko deposited cash balance. Separate from non-cash reusable connection credits.';
comment on table public.wallet_ledger is 'Append-only audit ledger for verified deposits and EduSoko service payments.';


-- Only show credits that can actually be redeemed in the current conversation.
-- A credit originating from this same conversation must be used on another one.
create or replace function public.connection_fee_status(p_conversation_id uuid)
returns table(
  is_unlocked boolean,
  payment_status text,
  paid_at timestamptz,
  buyer_paid boolean,
  seller_paid boolean,
  current_user_paid boolean,
  unlock_requested boolean,
  credit_balance_kes integer
)
language plpgsql volatile security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  conv public.conversations%rowtype;
  legacy_paid boolean := false;
  buyer_has_paid boolean := false;
  seller_has_paid boolean := false;
  actor_has_paid boolean := false;
  credit_balance integer := 0;
begin
  if actor is null then raise exception 'Sign in is required.'; end if;
  perform public.process_expired_connection_unlocks();
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or actor not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;

  select coalesce(sum(c.amount_kes), 0)::integer into credit_balance
  from public.connection_fee_credits c
  where c.user_id = actor and c.consumed_at is null
    and not exists (
      select 1 from public.connection_fee_payments source_payment
      where source_payment.id = c.source_payment_id
        and source_payment.conversation_id = p_conversation_id
    );

  if not exists (
    select 1 from public.listings l
    where l.listing_type in ('sale','exchange')
      and (l.id = conv.listing_id or exists (
        select 1 from public.conversation_listings cl
        where cl.conversation_id = conv.id and cl.listing_id = l.id
      ))
  ) then
    return query select true, 'not_required'::text, null::timestamptz,
      true, true, true, false, credit_balance;
    return;
  end if;

  select exists (select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.buyer_id = conv.buyer_id
      and p.amount_kes = 50 and p.status = 'paid') into legacy_paid;
  select exists (select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.payer_id = conv.buyer_id
      and p.amount_kes = 35 and p.status = 'paid') into buyer_has_paid;
  select exists (select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.payer_id = conv.seller_id
      and p.amount_kes = 35 and p.status = 'paid') into seller_has_paid;
  actor_has_paid := case when actor = conv.buyer_id then buyer_has_paid else seller_has_paid end;

  return query select
    legacy_paid or (buyer_has_paid and seller_has_paid),
    case
      when legacy_paid or (buyer_has_paid and seller_has_paid) then 'paid'
      when actor_has_paid then 'waiting_for_other_party'
      else coalesce((select p.status from public.connection_fee_payments p
        where p.conversation_id = conv.id and p.payer_id = actor
        order by p.created_at desc limit 1), 'unpaid')
    end,
    case when legacy_paid then (
      select p.paid_at from public.connection_fee_payments p
      where p.conversation_id = conv.id and p.amount_kes = 50 and p.status = 'paid'
      order by p.paid_at desc limit 1
    ) else (
      select max(p.paid_at) from public.connection_fee_payments p
      where p.conversation_id = conv.id and p.amount_kes = 35 and p.status = 'paid'
    ) end,
    legacy_paid or buyer_has_paid,
    legacy_paid or seller_has_paid,
    legacy_paid or actor_has_paid,
    conv.connection_unlock_requested_at is not null,
    credit_balance;
end;
$$;
revoke all on function public.connection_fee_status(uuid) from public, anon;
grant execute on function public.connection_fee_status(uuid) to authenticated;
