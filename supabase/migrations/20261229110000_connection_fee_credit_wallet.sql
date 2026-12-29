-- EduSoko connection credits: a lone KSh 35 payment becomes reusable
-- credit when the other participant has not paid within 24 hours.
alter table public.connection_fee_payments
  drop constraint if exists connection_fee_payments_status_check;
alter table public.connection_fee_payments
  add constraint connection_fee_payments_status_check
  check (status in ('pending','initiated','paid','failed','expired','refunded','credited'));
alter table public.connection_fee_payments
  alter column phone_number drop not null;

create table if not exists public.connection_fee_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  amount_kes integer not null check (amount_kes = 35),
  source_payment_id uuid not null unique references public.connection_fee_payments(id) on delete restrict,
  consumed_for_payment_id uuid unique references public.connection_fee_payments(id) on delete restrict,
  created_at timestamptz not null default now(),
  consumed_at timestamptz,
  constraint connection_fee_credit_consumption_consistent
    check ((consumed_for_payment_id is null and consumed_at is null)
      or (consumed_for_payment_id is not null and consumed_at is not null))
);
create index if not exists connection_fee_credits_available_by_user
  on public.connection_fee_credits(user_id, created_at)
  where consumed_at is null;
alter table public.connection_fee_credits enable row level security;
revoke all on public.connection_fee_credits from anon, authenticated;
grant select on public.connection_fee_credits to authenticated;
drop policy if exists "Users can view own connection credits" on public.connection_fee_credits;
create policy "Users can view own connection credits"
  on public.connection_fee_credits for select to authenticated
  using (user_id = auth.uid() or public.is_app_admin());

-- Idempotent, row-locked expiry processing. A paid KSh 35 fee is converted
-- exactly once, and only when the second member has not paid within 24 hours.
create or replace function public.process_expired_connection_unlocks()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  conv record;
  payment record;
  converted integer := 0;
begin
  for conv in
    select c.id, c.buyer_id, c.seller_id
    from public.conversations c
    where c.connection_unlock_requested_at <= now() - interval '24 hours'
      and exists (
        select 1 from public.listings l
        where l.listing_type in ('sale','exchange')
          and (
            l.id = c.listing_id
            or exists (
              select 1 from public.conversation_listings cl
              where cl.conversation_id = c.id and cl.listing_id = l.id
            )
          )
      )
      and not exists (
        select 1 from public.connection_fee_payments p
        where p.conversation_id = c.id and p.amount_kes = 50
          and p.buyer_id = c.buyer_id and p.status = 'paid'
      )
      and not (
        exists (select 1 from public.connection_fee_payments p
          where p.conversation_id = c.id and p.payer_id = c.buyer_id
            and p.amount_kes = 35 and p.status = 'paid')
        and
        exists (select 1 from public.connection_fee_payments p
          where p.conversation_id = c.id and p.payer_id = c.seller_id
            and p.amount_kes = 35 and p.status = 'paid')
      )
    for update skip locked
  loop
    for payment in
      select p.id, p.payer_id
      from public.connection_fee_payments p
      where p.conversation_id = conv.id
        and p.amount_kes = 35 and p.status = 'paid'
        and p.payer_id in (conv.buyer_id, conv.seller_id)
      for update
    loop
      update public.connection_fee_payments
      set status = 'credited',
          result_description = 'KSh 35 converted to reusable EduSoko connection credit after the 24-hour connection window.',
          updated_at = now()
      where id = payment.id and status = 'paid';

      if found then
        insert into public.connection_fee_credits(user_id, amount_kes, source_payment_id)
        values (payment.payer_id, 35, payment.id)
        on conflict (source_payment_id) do nothing;
        converted := converted + 1;
      end if;
    end loop;

    update public.conversations
    set connection_unlock_requested_at = null,
        connection_unlock_requested_by = null
    where id = conv.id;
  end loop;
  return converted;
end;
$$;
revoke all on function public.process_expired_connection_unlocks() from public, anon, authenticated;
grant execute on function public.process_expired_connection_unlocks() to service_role;

-- A credit is redeemed inside the same database transaction that creates the
-- paid fee record. Row locking and the unique redemption key prevent double use.
create or replace function public.apply_connection_fee_credit(p_conversation_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  conv public.conversations%rowtype;
  listing_id uuid;
  credit public.connection_fee_credits%rowtype;
  new_payment_id uuid;
begin
  if actor is null then raise exception 'Sign in is required.'; end if;
  perform public.process_expired_connection_unlocks();

  select * into conv from public.conversations
  where id = p_conversation_id for update;
  if not found or actor not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;

  if exists (
    select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.buyer_id = conv.buyer_id
      and p.amount_kes = 50 and p.status = 'paid'
  ) or (
    exists (select 1 from public.connection_fee_payments p
      where p.conversation_id = conv.id and p.payer_id = conv.buyer_id
        and p.amount_kes = 35 and p.status = 'paid')
    and exists (select 1 from public.connection_fee_payments p
      where p.conversation_id = conv.id and p.payer_id = conv.seller_id
        and p.amount_kes = 35 and p.status = 'paid')
  ) then
    return false;
  end if;

  if exists (
    select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.payer_id = actor
      and p.amount_kes = 35 and p.status = 'paid'
  ) then return false; end if;

  select l.id into listing_id
  from public.listings l
  where l.listing_type in ('sale','exchange')
    and (
      l.id = conv.listing_id
      or exists (
        select 1 from public.conversation_listings cl
        where cl.conversation_id = conv.id and cl.listing_id = l.id
      )
    )
  order by (l.id = conv.listing_id) desc
  limit 1;
  if listing_id is null then return false; end if;

  select * into credit
  from public.connection_fee_credits
  where user_id = actor and consumed_at is null
    and not exists (
      select 1 from public.connection_fee_payments source_payment
      where source_payment.id = connection_fee_credits.source_payment_id
        and source_payment.conversation_id = p_conversation_id
    )
  order by created_at, id
  for update skip locked
  limit 1;
  if not found then return false; end if;

  insert into public.connection_fee_payments(
    conversation_id, listing_id, buyer_id, seller_id, payer_id,
    amount_kes, provider, status, phone_number, paid_at,
    result_code, result_description
  ) values (
    conv.id, listing_id, conv.buyer_id, conv.seller_id, actor,
    35, 'mpesa', 'paid', null, now(),
    'CREDIT', 'Paid using an existing EduSoko connection credit.'
  ) returning id into new_payment_id;

  update public.connection_fee_credits
  set consumed_for_payment_id = new_payment_id,
      consumed_at = now()
  where id = credit.id and consumed_at is null;

  if not found then
    raise exception 'Connection credit was already used. Refresh and try again.';
  end if;
  return true;
end;
$$;
revoke all on function public.apply_connection_fee_credit(uuid) from public, anon;
grant execute on function public.apply_connection_fee_credit(uuid) to authenticated;

create or replace function public.connection_fee_credit_balance()
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount_kes), 0)::integer
  from public.connection_fee_credits
  where user_id = auth.uid() and consumed_at is null;
$$;
revoke all on function public.connection_fee_credit_balance() from public, anon;
grant execute on function public.connection_fee_credit_balance() to authenticated;

-- Show the signed-in participant their own available credit balance alongside
-- the two-sided payment state. No other member's credit history is exposed.
drop function if exists public.connection_fee_status(uuid);
create function public.connection_fee_status(p_conversation_id uuid)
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
language plpgsql stable security definer set search_path = ''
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
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or actor not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;

  select coalesce(sum(amount_kes), 0)::integer into credit_balance
  from public.connection_fee_credits
  where user_id = actor and consumed_at is null
    and not exists (
      select 1 from public.connection_fee_payments source_payment
      where source_payment.id = connection_fee_credits.source_payment_id
        and source_payment.conversation_id = p_conversation_id
    );

  if not exists (
    select 1 from public.listings l
    where l.listing_type in ('sale','exchange')
      and (
        l.id = conv.listing_id
        or exists (
          select 1 from public.conversation_listings cl
          where cl.conversation_id = conv.id and cl.listing_id = l.id
        )
      )
  ) then
    return query select true, 'not_required'::text, null::timestamptz,
      true, true, true, false, credit_balance;
    return;
  end if;

  select exists (
    select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.buyer_id = conv.buyer_id
      and p.amount_kes = 50 and p.status = 'paid'
  ) into legacy_paid;
  select exists (
    select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.payer_id = conv.buyer_id
      and p.amount_kes = 35 and p.status = 'paid'
  ) into buyer_has_paid;
  select exists (
    select 1 from public.connection_fee_payments p
    where p.conversation_id = conv.id and p.payer_id = conv.seller_id
      and p.amount_kes = 35 and p.status = 'paid'
  ) into seller_has_paid;
  actor_has_paid := case when actor = conv.buyer_id then buyer_has_paid else seller_has_paid end;

  return query select
    legacy_paid or (buyer_has_paid and seller_has_paid),
    case
      when legacy_paid or (buyer_has_paid and seller_has_paid) then 'paid'
      when actor_has_paid then 'waiting_for_other_party'
      else coalesce((
        select p.status from public.connection_fee_payments p
        where p.conversation_id = conv.id and p.payer_id = actor
        order by p.created_at desc limit 1
      ), 'unpaid')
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

comment on table public.connection_fee_credits is
  'Reusable KSh 35 EduSoko connection credits created when only one member pays and the 24-hour connection window expires. Each credit can be redeemed once.';


create index if not exists conversations_connection_unlock_expiry
  on public.conversations(connection_unlock_requested_at)
  where connection_unlock_requested_at is not null;

-- Process old requests before starting a fresh 24-hour window.
create or replace function public.request_connection_unlock(p_conversation_id uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  conv public.conversations%rowtype;
  recipient uuid;
  first_request boolean := false;
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  perform public.process_expired_connection_unlocks();
  select * into conv from public.conversations where id = p_conversation_id for update;
  if not found or auth.uid() not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;
  if not exists (
    select 1 from public.listings l
    where l.listing_type in ('sale','exchange')
      and (
        l.id = conv.listing_id
        or exists (
          select 1 from public.conversation_listings cl
          where cl.conversation_id = conv.id and cl.listing_id = l.id
        )
      )
  ) then return 'not_required'; end if;
  if public.conversation_connection_unlocked(conv.id) then return 'unlocked'; end if;
  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = conv.buyer_id and b.blocked_user_id = conv.seller_id)
       or (b.blocker_id = conv.seller_id and b.blocked_user_id = conv.buyer_id)
  ) then
    raise exception 'Connection unlock is unavailable while either member has blocked the other.';
  end if;

  recipient := case when auth.uid() = conv.buyer_id then conv.seller_id else conv.buyer_id end;
  first_request := conv.connection_unlock_requested_at is null;
  update public.conversations
  set connection_unlock_requested_at = coalesce(connection_unlock_requested_at, now()),
      connection_unlock_requested_by = coalesce(connection_unlock_requested_by, auth.uid())
  where id = conv.id;

  if first_request then
    perform public.create_notification(
      recipient, 'system', 'Connection request',
      'A member wants to connect outside EduSoko. Each of you pays KSh 35 to unlock phone, optional WhatsApp contact and private location sharing. Access opens after both payments are verified.',
      '/account/messages/' || conv.id::text,
      'connection_unlock', conv.id, auth.uid()
    );
  end if;
  return 'requested';
end;
$$;
revoke all on function public.request_connection_unlock(uuid) from public, anon;
grant execute on function public.request_connection_unlock(uuid) to authenticated;

-- Status refreshes also process expired requests, so credits become visible
-- even if a participant does not immediately start another connection.
drop function if exists public.connection_fee_status(uuid);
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

  select coalesce(sum(amount_kes), 0)::integer into credit_balance
  from public.connection_fee_credits
  where user_id = actor and consumed_at is null;

  if not exists (
    select 1 from public.listings l
    where l.listing_type in ('sale','exchange')
      and (
        l.id = conv.listing_id
        or exists (
          select 1 from public.conversation_listings cl
          where cl.conversation_id = conv.id and cl.listing_id = l.id
        )
      )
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
      else coalesce((
        select p.status from public.connection_fee_payments p
        where p.conversation_id = conv.id and p.payer_id = actor
        order by p.created_at desc limit 1
      ), 'unpaid')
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
