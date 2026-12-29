-- EduSoko two-sided KSh 35 connection unlock.
-- Existing KSh 50 buyer-paid unlocks remain valid and are grandfathered.
alter table public.connection_fee_payments
  add column if not exists payer_id uuid references auth.users(id) on delete restrict;

update public.connection_fee_payments
set payer_id = buyer_id
where payer_id is null;

alter table public.connection_fee_payments
  alter column payer_id set not null;

alter table public.connection_fee_payments
  drop constraint if exists connection_fee_payments_amount_kes_check;
alter table public.connection_fee_payments
  add constraint connection_fee_payments_amount_kes_check
  check ((amount_kes = 35) or (amount_kes = 50));

drop index if exists public.connection_fee_one_paid_per_buyer_conversation;
drop index if exists public.connection_fee_one_open_attempt_per_conversation;

create unique index if not exists connection_fee_one_paid_per_payer_conversation
  on public.connection_fee_payments(payer_id, conversation_id)
  where status = 'paid';
create unique index if not exists connection_fee_one_open_attempt_per_payer_conversation
  on public.connection_fee_payments(payer_id, conversation_id)
  where status in ('pending','initiated');
create index if not exists connection_fee_payer_lookup
  on public.connection_fee_payments(conversation_id, payer_id, created_at desc);

alter table public.conversations
  add column if not exists connection_unlock_requested_at timestamptz,
  add column if not exists connection_unlock_requested_by uuid references auth.users(id) on delete set null;

create or replace function public.conversation_connection_unlocked(p_conversation_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations c
    where c.id = p_conversation_id
      and auth.uid() in (c.buyer_id, c.seller_id)
      and (
        -- Giveaways and other no-fee conversations remain contact-accessible.
        not exists (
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
        or
        -- Preserve the original KSh 50 buyer-paid unlocks.
        exists (
          select 1 from public.connection_fee_payments p
          where p.conversation_id = c.id
            and p.buyer_id = c.buyer_id
            and p.amount_kes = 50
            and p.status = 'paid'
        )
        or (
          exists (
            select 1 from public.connection_fee_payments p
            where p.conversation_id = c.id
              and p.payer_id = c.buyer_id
              and p.amount_kes = 35
              and p.status = 'paid'
          )
          and exists (
            select 1 from public.connection_fee_payments p
            where p.conversation_id = c.id
              and p.payer_id = c.seller_id
              and p.amount_kes = 35
              and p.status = 'paid'
          )
        )
      )
  );
$$;
revoke all on function public.conversation_connection_unlocked(uuid) from public, anon;
grant execute on function public.conversation_connection_unlocked(uuid) to authenticated, service_role;

drop function if exists public.connection_fee_status(uuid);
create function public.connection_fee_status(p_conversation_id uuid)
returns table(
  is_unlocked boolean,
  payment_status text,
  paid_at timestamptz,
  buyer_paid boolean,
  seller_paid boolean,
  current_user_paid boolean,
  unlock_requested boolean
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
begin
  if actor is null then raise exception 'Sign in is required.'; end if;
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or actor not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;

  if not exists (
    select 1
    from public.listings l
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
      true, true, true, false;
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

  return query
  select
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
    conv.connection_unlock_requested_at is not null;
end;
$$;
revoke all on function public.connection_fee_status(uuid) from public, anon;
grant execute on function public.connection_fee_status(uuid) to authenticated;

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
  select * into conv from public.conversations where id = p_conversation_id for update;
  if not found or auth.uid() not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;

  if not exists (
    select 1
    from public.listings l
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

-- Enforce contact and location protection for new messages, edits and image attachments.
create or replace function public.guard_unpaid_contact_sharing()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  conv public.conversations%rowtype;
  requires_fee boolean;
  candidate text;
begin
  select * into conv from public.conversations where id = new.conversation_id;
  if not found then return new; end if;

  select exists (
    select 1 from public.listings l
    where l.listing_type in ('sale','exchange')
      and (
        l.id = conv.listing_id
        or exists (
          select 1 from public.conversation_listings cl
          where cl.conversation_id = conv.id and cl.listing_id = l.id
        )
      )
  ) into requires_fee;

  if not requires_fee or public.conversation_connection_unlocked(conv.id) then
    return new;
  end if;

  candidate := coalesce(new.body, '');

  if coalesce(new.attachment_path, '') <> '' then
    raise exception 'Images can be shared after both members complete the KSh 35 connection unlock.';
  end if;

  if candidate ~* '([a-z0-9._%+-]+[[:space:]]*@[[:space:]]*[a-z0-9.-]+[[:space:]]*[.][[:space:]]*[a-z]{2,})'
    or candidate ~* '((https?://|www[.])|[a-z0-9-]+[.](com|net|org|co[.]ke|me|app|io)(/|[[:space:]]|$))'
    or candidate ~* '((\+?254|0)[[:space:].()_-]*[17]([[:space:].()_-]*[0-9]){8})'
    or candidate ~* '(^|[^a-z0-9])@[a-z0-9._]{2,}'
    or candidate ~* '([[:alnum:]_.+-]+[[:space:]]+at[[:space:]]+[[:alnum:]_-]+[[:space:]]+dot[[:space:]]+[[:alpha:]]{2,})'
    or candidate ~* '((zero|oh|one|two|three|four|five|six|seven|eight|nine)([[:space:]-]+(zero|oh|one|two|three|four|five|six|seven|eight|nine)){6,})'
    or candidate ~* '(dot[[:space:]]+([[:alpha:]]{2,})|at[[:space:]]+(gmail|yahoo|outlook|hotmail)|https?[[:space:]]+colon[[:space:]]+slash|www[[:space:]]+dot)'
    or candidate ~* '(whats[[:space:]]*app|wa[.]me|instagram|insta([[:space:]]*gram)?|tiktok|tik[[:space:]]*tok|facebook|telegram|snapchat|signal|twitter|x[.]com|dm[[:space:]]*me|inbox[[:space:]]*me|call[[:space:]]*me|text[[:space:]]*me|my[[:space:]]*(number|email|contact|address)|share[[:space:]]*(your[[:space:]]*)?(number|contact|email|location|pin|address)|send[[:space:]]*(me[[:space:]]*)?(your[[:space:]]*)?(number|contact|email|location|pin|address)|pickup[[:space:]]+address|collection[[:space:]]+address|home[[:space:]]+address|my[[:space:]]+place|meet[[:space:]]+at)'
    or candidate ~* '(-?[0-9]{1,2}[.][0-9]{4,}[,[:space:]]+-?[0-9]{1,3}[.][0-9]{4,})'
  then
    raise exception 'Keep contact details, social handles, links, map pins and images inside EduSoko until both members complete the KSh 35 connection unlock.';
  end if;

  return new;
end;
$$;

drop trigger if exists messages_guard_unpaid_contact_sharing on public.messages;
create trigger messages_guard_unpaid_contact_sharing
before insert or update of body, attachment_path on public.messages
for each row execute function public.guard_unpaid_contact_sharing();

-- Database-level location gates cover RPC writes as well as direct API attempts.
create or replace function public.guard_unpaid_location_sharing()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if not public.conversation_connection_unlocked(new.conversation_id) and exists (
    select 1 from public.conversations c
    where c.id = new.conversation_id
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
  ) then
    raise exception 'Both members must complete the KSh 35 connection unlock before sharing private locations.';
  end if;
  return new;
end;
$$;

drop trigger if exists conversation_pins_require_unlock on public.conversation_location_pins;
create trigger conversation_pins_require_unlock
before insert or update on public.conversation_location_pins
for each row execute function public.guard_unpaid_location_sharing();

drop trigger if exists conversation_live_locations_require_unlock on public.conversation_live_locations;
create trigger conversation_live_locations_require_unlock
before insert or update on public.conversation_live_locations
for each row execute function public.guard_unpaid_location_sharing();

drop policy if exists "Conversation participants read shared pins" on public.conversation_location_pins;
create policy "Conversation participants read shared pins" on public.conversation_location_pins
for select to authenticated using (
  exists (
    select 1 from public.conversations c
    where c.id = conversation_id and auth.uid() in (c.buyer_id, c.seller_id)
      and (
        not exists (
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
        or public.conversation_connection_unlocked(c.id)
      )
  )
);

drop policy if exists "Conversation participants read live locations" on public.conversation_live_locations;
create policy "Conversation participants read live locations" on public.conversation_live_locations
for select to authenticated using (
  expires_at > now()
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and auth.uid() in (c.buyer_id, c.seller_id)
      and (
        not exists (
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
        or public.conversation_connection_unlocked(c.id)
      )
  )
);

comment on table public.connection_fee_payments is
  'EduSoko connection-fee ledger. New connections require KSh 35 from each participant; legacy verified KSh 50 buyer-paid unlocks remain valid. Item payments are never stored here.';
comment on function public.connection_fee_status(uuid) is
  'Returns each participant payment state and unlock status for a shared buyer/seller conversation.';


-- Return the seller's private phone only to members of a fully unlocked thread.
create or replace function public.get_unlocked_seller_contact(p_conversation_id uuid)
returns text
language plpgsql stable security definer set search_path = ''
as $$
declare conv public.conversations%rowtype; seller_phone text;
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or auth.uid() not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;
  if not public.conversation_connection_unlocked(conv.id) then
    raise exception 'Both members must complete the connection unlock first.';
  end if;
  select p.phone into seller_phone from public.profiles p where p.id = conv.seller_id;
  return seller_phone;
end;
$$;
revoke all on function public.get_unlocked_seller_contact(uuid) from public, anon;
grant execute on function public.get_unlocked_seller_contact(uuid) to authenticated;

-- Notify the seller only that the buyer opened the WhatsApp contact.
-- EduSoko does not send WhatsApp messages on the buyer's behalf.
create or replace function public.notify_whatsapp_contact_opened(p_conversation_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare conv public.conversations%rowtype;
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  select * into conv from public.conversations where id = p_conversation_id;
  if not found or auth.uid() <> conv.buyer_id then
    raise exception 'Only the buyer in this conversation can open the seller WhatsApp contact.';
  end if;
  if not public.conversation_connection_unlocked(conv.id) then
    raise exception 'Complete both connection payments before opening WhatsApp.';
  end if;
  if not exists (
    select 1 from public.notifications n
    where n.user_id = conv.seller_id
      and n.actor_id = conv.buyer_id
      and n.entity_type = 'connection'
      and n.entity_id = conv.id
      and n.title = 'Buyer opened your WhatsApp contact'
      and n.created_at > now() - interval '10 minutes'
  ) then
    perform public.create_notification(
      conv.seller_id, 'system', 'Buyer opened your WhatsApp contact',
      'A buyer you connected with through EduSoko has opened your WhatsApp contact to continue discussing the product. Please check your WhatsApp.',
      '/account/messages/' || conv.id::text,
      'connection', conv.id, conv.buyer_id
    );
  end if;
end;
$$;
revoke all on function public.notify_whatsapp_contact_opened(uuid) from public, anon;
grant execute on function public.notify_whatsapp_contact_opened(uuid) to authenticated;


-- Each participant may inspect only their own payment record. The status RPC
-- exposes the other member's paid/unpaid state without exposing their M-Pesa number.
drop policy if exists "Connection participants can view own fee payment" on public.connection_fee_payments;
create policy "Payers can view their own connection fee payment"
  on public.connection_fee_payments for select to authenticated
  using (payer_id = auth.uid() or public.is_app_admin());


-- Hide legacy contact-bearing messages too, not only messages created after this migration.
create or replace function public.message_contains_contact_or_location(p_body text)
returns boolean
language sql immutable set search_path = ''
as $$
  select coalesce(p_body, '') ~* '([a-z0-9._%+-]+[[:space:]]*@[[:space:]]*[a-z0-9.-]+[[:space:]]*[.][[:space:]]*[a-z]{2,})'
    or coalesce(p_body, '') ~* '((https?://|www[.])|[a-z0-9-]+[.](com|net|org|co[.]ke|me|app|io)(/|[[:space:]]|$))'
    or coalesce(p_body, '') ~* '((\+?254|0)[[:space:].()_-]*[17]([[:space:].()_-]*[0-9]){8})'
    or coalesce(p_body, '') ~* '(^|[^a-z0-9])@[a-z0-9._]{2,}'
    or coalesce(p_body, '') ~* '([[:alnum:]_.+-]+[[:space:]]+at[[:space:]]+[[:alnum:]_-]+[[:space:]]+dot[[:space:]]+[[:alpha:]]{2,})'
    or coalesce(p_body, '') ~* '((zero|oh|one|two|three|four|five|six|seven|eight|nine)([[:space:]-]+(zero|oh|one|two|three|four|five|six|seven|eight|nine)){6,})'
    or coalesce(p_body, '') ~* '(dot[[:space:]]+([[:alpha:]]{2,})|at[[:space:]]+(gmail|yahoo|outlook|hotmail)|https?[[:space:]]+colon[[:space:]]+slash|www[[:space:]]+dot)'
    or coalesce(p_body, '') ~* '(whats[[:space:]]*app|wa[.]me|instagram|insta([[:space:]]*gram)?|tiktok|tik[[:space:]]*tok|facebook|telegram|snapchat|signal|twitter|x[.]com|dm[[:space:]]*me|inbox[[:space:]]*me|call[[:space:]]*me|text[[:space:]]*me|my[[:space:]]*(number|email|contact|address)|share[[:space:]]*(your[[:space:]]*)?(number|contact|email|location|pin|address)|send[[:space:]]*(me[[:space:]]*)?(your[[:space:]]*)?(number|contact|email|location|pin|address)|pickup[[:space:]]+address|collection[[:space:]]+address|home[[:space:]]+address|my[[:space:]]+place|meet[[:space:]]+at)'
    or coalesce(p_body, '') ~* '(-?[0-9]{1,2}[.][0-9]{4,}[,[:space:]]+-?[0-9]{1,3}[.][0-9]{4,})';
$$;
revoke all on function public.message_contains_contact_or_location(text) from public, anon;
grant execute on function public.message_contains_contact_or_location(text) to authenticated;

drop policy if exists "Hide pre-unlock contact-bearing messages" on public.messages;
create policy "Hide pre-unlock contact-bearing messages"
  on public.messages as restrictive for select to authenticated
  using (
    public.is_app_admin()
    or public.conversation_connection_unlocked(conversation_id)
    or (
      coalesce(attachment_path, '') = ''
      and not public.message_contains_contact_or_location(body)
    )
  );


-- Inbox previews are stored on conversations separately from message rows.
-- Redact legacy previews that would otherwise bypass the message read policy.
update public.conversations c
set last_message_preview = 'Contact details are hidden until both members unlock this connection.'
where not (
    exists (
      select 1 from public.connection_fee_payments p
      where p.conversation_id = c.id and p.buyer_id = c.buyer_id
        and p.amount_kes = 50 and p.status = 'paid'
    )
    or (
      exists (
        select 1 from public.connection_fee_payments p
        where p.conversation_id = c.id and p.payer_id = c.buyer_id
          and p.amount_kes = 35 and p.status = 'paid'
      )
      and exists (
        select 1 from public.connection_fee_payments p
        where p.conversation_id = c.id and p.payer_id = c.seller_id
          and p.amount_kes = 35 and p.status = 'paid'
      )
    )
  )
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
  and public.message_contains_contact_or_location(c.last_message_preview);


-- The storage bucket has its own read policy, separate from messages RLS.
-- Gate image objects as well so an uploaded file cannot be fetched directly.
drop policy if exists "Gate conversation image reads until unlocked" on storage.objects;
create policy "Gate conversation image reads until unlocked"
  on storage.objects as restrictive for select to authenticated
  using (
    bucket_id <> 'conversation-images'
    or public.is_app_admin()
    or exists (
      select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and public.conversation_connection_unlocked(c.id)
    )
  );
