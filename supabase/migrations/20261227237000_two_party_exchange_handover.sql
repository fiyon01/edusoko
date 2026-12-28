-- Two-party exchange handover. No cash payment is tracked for swaps.
create table if not exists public.exchange_handoffs (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete restrict,
  listing_title text not null,
  listing_image_url text,
  item_location text not null,
  conversation_id uuid not null references public.conversations(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'awaiting_both'
    check (status in ('awaiting_both','completed','cancelled','disputed')),
  buyer_confirmed_at timestamptz,
  seller_confirmed_at timestamptz,
  dispute_reason text,
  dispute_details text not null default '',
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint exchange_participants_differ check (buyer_id <> seller_id)
);
create unique index if not exists exchange_one_open_per_listing
  on public.exchange_handoffs(listing_id) where status <> 'cancelled';
create index if not exists exchange_handoffs_participants_created
  on public.exchange_handoffs(seller_id, buyer_id, created_at desc);
alter table public.exchange_handoffs enable row level security;
grant select on public.exchange_handoffs to authenticated;
drop policy if exists "Exchange participants can view handovers" on public.exchange_handoffs;
create policy "Exchange participants can view handovers" on public.exchange_handoffs
 for select to authenticated using (auth.uid() in (buyer_id,seller_id) or public.is_app_admin());
revoke insert,update,delete on public.exchange_handoffs from anon,authenticated;

create or replace function public.start_exchange_handover(p_conversation_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); conv public.conversations%rowtype; item public.listings%rowtype; handover_id uuid;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 select * into conv from public.conversations where id=p_conversation_id;
 if not found or conv.seller_id<>actor then raise exception 'Only the listing owner can start this exchange.'; end if;
 select * into item from public.listings where id=conv.listing_id for update;
 if not found or item.seller_id<>actor or item.listing_type<>'exchange' or item.status not in ('active','reserved') then
  raise exception 'This item is no longer available for an exchange.';
 end if;
 if exists(select 1 from public.user_blocks b where
  (b.blocker_id=conv.buyer_id and b.blocked_user_id=conv.seller_id) or
  (b.blocker_id=conv.seller_id and b.blocked_user_id=conv.buyer_id)) then
  raise exception 'This exchange cannot start because messaging is blocked between these accounts.';
 end if;
 select id into handover_id from public.exchange_handoffs where listing_id=item.id and status<>'cancelled';
 if handover_id is not null then
  if exists(select 1 from public.exchange_handoffs where id=handover_id and conversation_id=conv.id) then return handover_id; end if;
  raise exception 'This item already has an exchange arrangement with another member.';
 end if;
 if item.status='active' then update public.listings set status='reserved' where id=item.id; end if;
 insert into public.exchange_handoffs(listing_id,listing_title,listing_image_url,item_location,conversation_id,buyer_id,seller_id)
 values(item.id,item.title,item.image_urls[1],item.item_location,conv.id,conv.buyer_id,conv.seller_id)
 returning id into handover_id;
 perform public.create_notification(conv.buyer_id,'system','Exchange handover started',
  'The seller started an exchange handover. Both of you must confirm after the items are exchanged.',
  '/account/exchanges/'||handover_id::text,'exchange_handover',handover_id,actor);
 return handover_id;
end;
$$;
revoke all on function public.start_exchange_handover(uuid) from public,anon;
grant execute on function public.start_exchange_handover(uuid) to authenticated;

create or replace function public.confirm_exchange_handover(p_handover_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare h public.exchange_handoffs%rowtype; item public.listings%rowtype; target_id uuid;
begin
 select listing_id into target_id from public.exchange_handoffs where id=p_handover_id;
 if target_id is null then raise exception 'Exchange handover not found.'; end if;
 select * into item from public.listings where id=target_id for update;
 if not found then raise exception 'Exchange item not found.'; end if;
 select * into h from public.exchange_handoffs where id=p_handover_id for update;
 if not found or auth.uid() not in (h.buyer_id,h.seller_id) then raise exception 'Exchange handover not found.'; end if;
 if h.status='completed' then return 'completed'; end if;
 if h.status<>'awaiting_both' then raise exception 'This exchange is not awaiting confirmation.'; end if;
 if auth.uid()=h.buyer_id then
  if h.buyer_confirmed_at is not null then return 'confirmation_recorded'; end if;
  update public.exchange_handoffs set buyer_confirmed_at=now() where id=h.id returning * into h;
 else
  if h.seller_confirmed_at is not null then return 'confirmation_recorded'; end if;
  update public.exchange_handoffs set seller_confirmed_at=now() where id=h.id returning * into h;
 end if;
 if h.buyer_confirmed_at is not null and h.seller_confirmed_at is not null then
  update public.exchange_handoffs set status='completed',completed_at=coalesce(completed_at,now()) where id=h.id;
  update public.listings set status='sold' where id=h.listing_id and status='reserved';
  perform public.create_notification(h.buyer_id,'system','Exchange completed','Both members confirmed the exchange handover.','/account/exchanges/'||h.id::text,'exchange_handover',h.id,h.seller_id);
  perform public.create_notification(h.seller_id,'system','Exchange completed','Both members confirmed the exchange handover.','/account/exchanges/'||h.id::text,'exchange_handover',h.id,h.buyer_id);
  return 'completed';
 end if;
 perform public.create_notification(case when auth.uid()=h.buyer_id then h.seller_id else h.buyer_id end,
  'system','Exchange confirmation received','The other member confirmed the handover. Please confirm only after the exchange has physically happened.',
  '/account/exchanges/'||h.id::text,'exchange_handover',h.id,auth.uid());
 return 'confirmation_recorded';
end;
$$;
revoke all on function public.confirm_exchange_handover(uuid) from public,anon;
grant execute on function public.confirm_exchange_handover(uuid) to authenticated;

create or replace function public.cancel_exchange_handover(p_handover_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare h public.exchange_handoffs%rowtype; item public.listings%rowtype; target_id uuid;
begin
 select listing_id into target_id from public.exchange_handoffs where id=p_handover_id;
 if target_id is null then raise exception 'Exchange handover not found.'; end if;
 select * into item from public.listings where id=target_id for update;
 select * into h from public.exchange_handoffs where id=p_handover_id for update;
 if not found or auth.uid() not in (h.buyer_id,h.seller_id) then raise exception 'Exchange handover not found.'; end if;
 if h.status<>'awaiting_both' or h.buyer_confirmed_at is not null or h.seller_confirmed_at is not null then
  raise exception 'This exchange cannot be cancelled after a handover confirmation. Raise an issue instead.';
 end if;
 update public.exchange_handoffs set status='cancelled' where id=h.id;
 update public.listings set status='active' where id=h.listing_id and status='reserved';
 perform public.create_notification(case when auth.uid()=h.buyer_id then h.seller_id else h.buyer_id end,
  'system','Exchange cancelled','The exchange arrangement was cancelled before either handover confirmation.',
  '/account/exchanges/'||h.id::text,'exchange_handover',h.id,auth.uid());
end;
$$;
revoke all on function public.cancel_exchange_handover(uuid) from public,anon;
grant execute on function public.cancel_exchange_handover(uuid) to authenticated;

create or replace function public.raise_exchange_issue(p_handover_id uuid,p_reason text,p_details text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare h public.exchange_handoffs%rowtype; admin_row record;
begin
 select * into h from public.exchange_handoffs where id=p_handover_id for update;
 if not found or auth.uid() not in (h.buyer_id,h.seller_id) then raise exception 'Exchange handover not found.'; end if;
 if h.status<>'awaiting_both' then raise exception 'This exchange cannot be disputed in its current state.'; end if;
 if p_reason not in ('item_not_received','item_different','other') then raise exception 'Choose a valid issue type.'; end if;
 if char_length(trim(coalesce(p_details,'')))>1000 then raise exception 'Details must be 1,000 characters or fewer.'; end if;
 update public.exchange_handoffs set status='disputed',dispute_reason=p_reason,dispute_details=left(trim(coalesce(p_details,'')),1000) where id=h.id;
 for admin_row in select user_id from public.app_admins loop
  perform public.create_notification(admin_row.user_id,'system','Exchange dispute submitted','A member raised an issue with an exchange handover.','/admin/sales-disputes','exchange_handover',h.id,auth.uid());
 end loop;
 perform public.create_notification(case when auth.uid()=h.buyer_id then h.seller_id else h.buyer_id end,
  'system','Exchange paused for review','A member raised an issue. Further confirmations are paused.','/account/exchanges/'||h.id::text,'exchange_handover',h.id,auth.uid());
end;
$$;
revoke all on function public.raise_exchange_issue(uuid,text,text) from public,anon;
grant execute on function public.raise_exchange_issue(uuid,text,text) to authenticated;


-- Exchange listings cannot be reopened or completed outside the two-party flow.
create or replace function public.guard_exchange_listing_completion()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 if new.listing_type='exchange' and new.status='active' and old.status='reserved'
    and exists(select 1 from public.exchange_handoffs h where h.listing_id=new.id and h.status not in ('cancelled')) then
  raise exception 'This exchange has an active handover. Cancel it through the exchange workflow before reopening the listing.';
 end if;
 if new.listing_type='exchange' and new.status='sold' and old.status is distinct from new.status
    and not exists(select 1 from public.exchange_handoffs h where h.listing_id=new.id and h.status='completed'
      and h.buyer_confirmed_at is not null and h.seller_confirmed_at is not null) then
  raise exception 'An exchange can only be completed after both members confirm the handover.';
 end if;
 return new;
end;
$$;
drop trigger if exists listings_guard_exchange_completion on public.listings;
create trigger listings_guard_exchange_completion
before update of status on public.listings
for each row execute function public.guard_exchange_listing_completion();
