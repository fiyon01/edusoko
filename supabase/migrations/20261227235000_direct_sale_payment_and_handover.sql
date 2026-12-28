-- EduSoko direct-payment sale workflow. No buyer funds pass through EduSoko.
create table if not exists public.marketplace_transactions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete restrict,
  listing_title text not null,
  listing_image_url text,
  item_location text not null,
  conversation_id uuid not null references public.conversations(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  amount_kes integer not null check (amount_kes > 0),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','payment_confirmed','completed','cancelled','disputed')),
  payment_status text not null default 'awaiting_buyer'
    check (payment_status in ('awaiting_buyer','buyer_reported','confirmed','disputed')),
  handover_status text not null default 'not_started'
    check (handover_status in ('not_started','awaiting_both','buyer_confirmed','seller_confirmed','completed')),
  buyer_payment_reported_at timestamptz,
  seller_payment_confirmed_at timestamptz,
  payment_confirmed_at timestamptz,
  buyer_handover_confirmed_at timestamptz,
  seller_handover_confirmed_at timestamptz,
  completed_at timestamptz,
  dispute_reason text,
  dispute_details text not null default '' check (char_length(dispute_details) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_transaction_participants_distinct check (buyer_id <> seller_id)
);
create unique index if not exists marketplace_transactions_one_active_conversation_idx
  on public.marketplace_transactions(conversation_id)
  where status <> 'cancelled';
create unique index if not exists marketplace_transactions_one_open_sale_idx
  on public.marketplace_transactions(listing_id)
  where status not in ('cancelled');
create index if not exists marketplace_transactions_seller_activity_idx
  on public.marketplace_transactions(seller_id, created_at desc);
create index if not exists marketplace_transactions_buyer_activity_idx
  on public.marketplace_transactions(buyer_id, created_at desc);

alter table public.marketplace_transactions enable row level security;
revoke all on public.marketplace_transactions from anon, authenticated;
grant select on public.marketplace_transactions to authenticated;
drop policy if exists "Transaction participants can read sale records" on public.marketplace_transactions;
create policy "Transaction participants can read sale records"
on public.marketplace_transactions for select to authenticated
using (
  (select auth.uid()) in (buyer_id,seller_id)
  or public.is_app_admin()
);

create or replace function public.marketplace_transaction_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists marketplace_transaction_updated_at on public.marketplace_transactions;
create trigger marketplace_transaction_updated_at
before update on public.marketplace_transactions
for each row execute function public.marketplace_transaction_set_updated_at();

-- A listing cannot be marked sold until a sale transaction has both payment
-- and handover confirmed by the relevant participants.
create or replace function public.guard_sale_listing_completion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and old.status = 'reserved'
     and new.listing_type = 'sale'
     and exists (
       select 1 from public.marketplace_transactions t
       where t.listing_id = new.id and t.status <> 'cancelled'
     ) then
    raise exception 'This item has an active sale arrangement and cannot be reopened until it is cancelled through the transaction workflow.';
  end if;
  if new.status = 'sold' and old.status is distinct from new.status
     and new.listing_type = 'sale'
     and not exists (
       select 1 from public.marketplace_transactions t
       where t.listing_id = new.id
         and t.status = 'completed'
         and t.payment_status = 'confirmed'
         and t.handover_status = 'completed'
     ) then
    raise exception 'A sale can only be completed after payment and handover are confirmed by both parties.';
  end if;
  return new;
end;
$$;
drop trigger if exists listings_guard_sale_completion on public.listings;
create trigger listings_guard_sale_completion
before update of status on public.listings
for each row execute function public.guard_sale_listing_completion();

-- Seller starts a transaction from the conversation with the agreed buyer.
-- The amount is snapshotted from the listing and cannot be edited by either party.
create or replace function public.start_sale_transaction(p_conversation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  conv public.conversations%rowtype;
  item public.listings%rowtype;
  transaction_id uuid;
begin
  if actor is null then raise exception 'Sign in is required.'; end if;
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or conv.seller_id <> actor then
    raise exception 'Only the seller can start this sale arrangement.';
  end if;
  select * into item from public.listings where id = conv.listing_id for update;
  if not found or item.seller_id <> actor or item.listing_type <> 'sale' or item.status not in ('active','reserved') then
    raise exception 'This product is no longer available for a sale arrangement.';
  end if;
  if exists (select 1 from public.user_blocks b where
    (b.blocker_id = conv.buyer_id and b.blocked_user_id = conv.seller_id)
    or (b.blocker_id = conv.seller_id and b.blocked_user_id = conv.buyer_id)) then
    raise exception 'This sale cannot be started because messaging is blocked between these accounts.';
  end if;
  select * into conv from public.conversations where id = p_conversation_id for update;
  if exists (select 1 from public.marketplace_transactions t where t.listing_id = item.id and t.status <> 'cancelled') then
    select id into transaction_id from public.marketplace_transactions
    where listing_id = item.id and status <> 'cancelled' and conversation_id = conv.id;
    if transaction_id is null then raise exception 'This item already has a sale arrangement with another buyer.'; end if;
    return transaction_id;
  end if;
  if item.status = 'active' then
    update public.listings set status = 'reserved' where id = item.id;
  end if;
  insert into public.marketplace_transactions(
    listing_id,listing_title,listing_image_url,item_location,conversation_id,buyer_id,seller_id,amount_kes
  ) values(item.id,item.title,item.image_urls[1],item.item_location,conv.id,conv.buyer_id,conv.seller_id,item.price_kes)
  returning id into transaction_id;
  perform public.create_notification(
    conv.buyer_id,'system','Sale handover started',
    'The seller has started the payment and handover steps for ' || item.title || '.',
    '/account/transactions/' || transaction_id::text,'marketplace_transaction',transaction_id,actor
  );
  return transaction_id;
end;
$$;
revoke all on function public.start_sale_transaction(uuid) from public, anon;
grant execute on function public.start_sale_transaction(uuid) to authenticated;

-- Buyer reports that they sent the agreed amount using the payment method
-- agreed directly with the seller. This is a statement, not proof of payment.
create or replace function public.report_sale_payment_sent(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.marketplace_transactions%rowtype;
begin
  select * into t from public.marketplace_transactions where id = p_transaction_id for update;
  if not found or t.buyer_id <> auth.uid() then raise exception 'Sale transaction not found.'; end if;
  if t.status <> 'awaiting_payment' then raise exception 'This transaction is not awaiting payment.'; end if;
  if t.payment_status = 'buyer_reported' then return; end if;
  if t.payment_status <> 'awaiting_buyer' then raise exception 'Payment cannot be reported in its current state.'; end if;
  update public.marketplace_transactions
    set payment_status = 'buyer_reported', buyer_payment_reported_at = now()
    where id = t.id;
  perform public.create_notification(
    t.seller_id,'system','Buyer reports payment sent',
    'The buyer says they have sent KSh ' || t.amount_kes::text || '. Confirm receipt in your own M-Pesa or bank account.',
    '/account/transactions/' || t.id::text,'marketplace_transaction',t.id,t.buyer_id
  );
end;
$$;
revoke all on function public.report_sale_payment_sent(uuid) from public, anon;
grant execute on function public.report_sale_payment_sent(uuid) to authenticated;

-- Only the seller can confirm that cleared funds are visible in their own account.
create or replace function public.confirm_sale_payment_received(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.marketplace_transactions%rowtype;
begin
  select * into t from public.marketplace_transactions where id = p_transaction_id for update;
  if not found or t.seller_id <> auth.uid() then raise exception 'Sale transaction not found.'; end if;
  if t.status = 'payment_confirmed' or t.status = 'completed' then return; end if;
  if t.status <> 'awaiting_payment' or t.payment_status <> 'buyer_reported' then
    raise exception 'The buyer must first report payment. Confirm only after checking your own account.';
  end if;
  update public.marketplace_transactions set
    payment_status = 'confirmed',
    seller_payment_confirmed_at = now(),
    payment_confirmed_at = now(),
    status = 'payment_confirmed',
    handover_status = 'awaiting_both'
  where id = t.id;
  perform public.create_notification(
    t.buyer_id,'system','Payment receipt confirmed',
    'The seller has confirmed receiving the payment. Arrange the item handover.',
    '/account/transactions/' || t.id::text,'marketplace_transaction',t.id,t.seller_id
  );
end;
$$;
revoke all on function public.confirm_sale_payment_received(uuid) from public, anon;
grant execute on function public.confirm_sale_payment_received(uuid) to authenticated;

-- Each participant independently confirms physical collection/delivery.
-- The listing is marked sold only after both confirmations.
create or replace function public.confirm_sale_handover(p_transaction_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  t public.marketplace_transactions%rowtype;
  item public.listings%rowtype;
  target_listing_id uuid;
begin
  select listing_id into target_listing_id from public.marketplace_transactions where id = p_transaction_id;
  if target_listing_id is null then raise exception 'Sale transaction not found.'; end if;
  select * into item from public.listings where id = target_listing_id for update;
  if not found then raise exception 'Sale item not found.'; end if;
  select * into t from public.marketplace_transactions where id = p_transaction_id for update;
  if not found or auth.uid() not in (t.buyer_id,t.seller_id) then
    raise exception 'Sale transaction not found.';
  end if;
  if t.status = 'completed' then return 'completed'; end if;
  if t.status <> 'payment_confirmed' or t.payment_status <> 'confirmed' then
    raise exception 'Payment must be confirmed before handover can be completed.';
  end if;
  if auth.uid() = t.buyer_id then
    if t.buyer_handover_confirmed_at is not null then return 'confirmation_recorded'; end if;
    update public.marketplace_transactions set
      buyer_handover_confirmed_at = coalesce(buyer_handover_confirmed_at,now()),
      handover_status = case when seller_handover_confirmed_at is not null then 'completed' else 'buyer_confirmed' end
    where id = t.id returning * into t;
  else
    if t.seller_handover_confirmed_at is not null then return 'confirmation_recorded'; end if;
    update public.marketplace_transactions set
      seller_handover_confirmed_at = coalesce(seller_handover_confirmed_at,now()),
      handover_status = case when buyer_handover_confirmed_at is not null then 'completed' else 'seller_confirmed' end
    where id = t.id returning * into t;
  end if;
  if t.buyer_handover_confirmed_at is not null and t.seller_handover_confirmed_at is not null then
    update public.marketplace_transactions set status = 'completed', handover_status = 'completed', completed_at = coalesce(completed_at,now()) where id = t.id;
    update public.listings set status = 'sold' where id = t.listing_id and status = 'reserved';
    perform public.create_notification(t.buyer_id,'system','Sale completed','Both parties confirmed the handover for your purchase.','/account/transactions/'||t.id::text,'marketplace_transaction',t.id,t.seller_id);
    perform public.create_notification(t.seller_id,'system','Sale completed','Both parties confirmed the handover. The sale is recorded in your history.','/account/transactions/'||t.id::text,'marketplace_transaction',t.id,t.buyer_id);
    return 'completed';
  end if;
  if auth.uid() = t.buyer_id then
    perform public.create_notification(t.seller_id,'system','Buyer confirmed handover','The buyer has confirmed receiving the item. Please confirm your handover too.','/account/transactions/'||t.id::text,'marketplace_transaction',t.id,t.buyer_id);
  else
    perform public.create_notification(t.buyer_id,'system','Seller confirmed handover','The seller has confirmed handing over the item. Please confirm receipt if you have received it.','/account/transactions/'||t.id::text,'marketplace_transaction',t.id,t.seller_id);
  end if;
  return 'confirmation_recorded';
end;
$$;
revoke all on function public.confirm_sale_handover(uuid) from public, anon;
grant execute on function public.confirm_sale_handover(uuid) to authenticated;

-- Either party may cancel before the buyer reports payment. Once payment is
-- reported, cancellation is frozen and a support review is required.
create or replace function public.cancel_sale_transaction(p_transaction_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.marketplace_transactions%rowtype; item public.listings%rowtype; target_listing_id uuid;
begin
  select listing_id into target_listing_id from public.marketplace_transactions where id = p_transaction_id;
  if target_listing_id is null then raise exception 'Sale transaction not found.'; end if;
  select * into item from public.listings where id = target_listing_id for update;
  if not found then raise exception 'Sale item not found.'; end if;
  select * into t from public.marketplace_transactions where id = p_transaction_id for update;
  if not found or auth.uid() not in (t.buyer_id,t.seller_id) then raise exception 'Sale transaction not found.'; end if;
  if t.status <> 'awaiting_payment' or t.payment_status <> 'awaiting_buyer' then
    raise exception 'This sale cannot be cancelled after payment has been reported. Contact EduSoko support.';
  end if;
  update public.marketplace_transactions set status = 'cancelled' where id = t.id;
  update public.listings set status = 'active' where id = t.listing_id and status = 'reserved';
  perform public.create_notification(
    case when auth.uid() = t.buyer_id then t.seller_id else t.buyer_id end,
    'system','Sale arrangement cancelled','The sale arrangement was cancelled before payment was reported.',
    '/account/transactions/'||t.id::text,'marketplace_transaction',t.id,auth.uid()
  );
end;
$$;
revoke all on function public.cancel_sale_transaction(uuid) from public, anon;
grant execute on function public.cancel_sale_transaction(uuid) to authenticated;

create or replace function public.raise_sale_transaction_issue(
  p_transaction_id uuid,
  p_reason text,
  p_details text default ''
)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.marketplace_transactions%rowtype; admin_row record;
begin
  select * into t from public.marketplace_transactions where id = p_transaction_id for update;
  if not found or auth.uid() not in (t.buyer_id,t.seller_id) then raise exception 'Sale transaction not found.'; end if;
  if t.status in ('completed','cancelled','disputed') then raise exception 'This transaction cannot be disputed in its current state.'; end if;
  if p_reason is null or p_reason not in ('payment_not_received','item_not_received','item_different','other') then raise exception 'Choose a valid issue type.'; end if;
  if char_length(trim(coalesce(p_details,''))) > 1000 then raise exception 'Details must be 1,000 characters or fewer.'; end if;
  update public.marketplace_transactions set
    status = 'disputed',
    payment_status = case when payment_status = 'confirmed' then 'confirmed' else 'disputed' end,
    dispute_reason = p_reason,
    dispute_details = left(trim(coalesce(p_details,'')),1000)
  where id = t.id;
  for admin_row in select user_id from public.app_admins loop
    perform public.create_notification(admin_row.user_id,'system','Sale dispute submitted',
      'A buyer or seller raised an issue with a sale transaction.',
      '/admin/sales-disputes','marketplace_transaction',t.id,auth.uid());
  end loop;
  perform public.create_notification(
    case when auth.uid() = t.buyer_id then t.seller_id else t.buyer_id end,
    'system','Sale needs attention','A participant raised an issue with this sale. Further confirmations are paused.',
    '/account/transactions/'||t.id::text,'marketplace_transaction',t.id,auth.uid()
  );
end;
$$;
revoke all on function public.raise_sale_transaction_issue(uuid,text,text) from public, anon;
grant execute on function public.raise_sale_transaction_issue(uuid,text,text) to authenticated;

-- Summary numbers are derived only from transaction records, never listing asking prices.
create or replace function public.seller_sales_summary()
returns table(
  confirmed_sales_total bigint,
  confirmed_sales_count bigint,
  awaiting_payment_count bigint,
  awaiting_handover_count bigint,
  completed_sales_count bigint
)
language sql stable security definer set search_path = '' as $$
  select
    coalesce(sum(t.amount_kes) filter (where t.payment_status = 'confirmed' and t.status <> 'disputed'),0)::bigint,
    count(*) filter (where t.payment_status = 'confirmed' and t.status <> 'disputed')::bigint,
    count(*) filter (where t.status = 'awaiting_payment')::bigint,
    count(*) filter (where t.status = 'payment_confirmed')::bigint,
    count(*) filter (where t.status = 'completed')::bigint
  from public.marketplace_transactions t
  where t.seller_id = (select auth.uid());
$$;
revoke all on function public.seller_sales_summary() from public, anon;
grant execute on function public.seller_sales_summary() to authenticated;

comment on table public.marketplace_transactions is
  'Direct buyer-to-seller sales. EduSoko does not collect, escrow, verify or transfer payments; confirmation is recorded from the participants.';


alter table public.marketplace_transactions
  add column if not exists admin_note text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

create or replace function public.review_sale_transaction_dispute(
  p_transaction_id uuid,
  p_admin_note text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if char_length(trim(coalesce(p_admin_note,''))) > 1000 then
    raise exception 'Review note must be 1,000 characters or fewer.';
  end if;
  update public.marketplace_transactions
  set admin_note = nullif(trim(coalesce(p_admin_note,'')),''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_transaction_id and status = 'disputed';
  if not found then raise exception 'Open sale dispute not found.'; end if;
end;
$$;
revoke all on function public.review_sale_transaction_dispute(uuid,text) from public, anon;
grant execute on function public.review_sale_transaction_dispute(uuid,text) to authenticated;
