-- Fix marketplace conversation visibility, seller reservation and permanent deletion.
-- Keep completed sale, exchange and fee ledgers intact when a chat is removed.

alter table public.marketplace_transactions alter column conversation_id drop not null;
alter table public.marketplace_transactions drop constraint if exists marketplace_transactions_conversation_id_fkey;
alter table public.marketplace_transactions add constraint marketplace_transactions_conversation_id_fkey
 foreign key(conversation_id) references public.conversations(id) on delete set null;

alter table public.connection_fee_payments alter column conversation_id drop not null;
alter table public.connection_fee_payments drop constraint if exists connection_fee_payments_conversation_id_fkey;
alter table public.connection_fee_payments add constraint connection_fee_payments_conversation_id_fkey
 foreign key(conversation_id) references public.conversations(id) on delete set null;

alter table public.exchange_handoffs alter column conversation_id drop not null;
alter table public.exchange_handoffs drop constraint if exists exchange_handoffs_conversation_id_fkey;
alter table public.exchange_handoffs add constraint exchange_handoffs_conversation_id_fkey
 foreign key(conversation_id) references public.conversations(id) on delete set null;

alter table public.marketplace_transactions
 add column if not exists connection_fee_unlocked_at timestamptz;

-- Snapshot the conversation unlock onto every sale transaction so delivery
-- remains available after the chat and its fee-to-conversation link are deleted.
create or replace function public.sync_connection_fee_unlock_to_transactions()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='paid' and new.paid_at is not null and new.conversation_id is not null then
  update public.marketplace_transactions set connection_fee_unlocked_at=coalesce(connection_fee_unlocked_at,new.paid_at)
  where conversation_id=new.conversation_id and buyer_id=new.buyer_id and seller_id=new.seller_id;
 end if;
 return new;
end;
$$;
drop trigger if exists connection_fee_unlock_sync_transactions on public.connection_fee_payments;
create trigger connection_fee_unlock_sync_transactions
after insert or update on public.connection_fee_payments
for each row execute function public.sync_connection_fee_unlock_to_transactions();

update public.marketplace_transactions t set connection_fee_unlocked_at=p.paid_at
from public.connection_fee_payments p
where p.conversation_id=t.conversation_id and p.buyer_id=t.buyer_id and p.seller_id=t.seller_id
 and p.status='paid' and t.connection_fee_unlocked_at is null;

-- Conversation participants must be able to read the associated listing even
-- after it is reserved, sold or otherwise inactive.
drop policy if exists "Public can view active listings" on public.listings;
create policy "Public can view active listings" on public.listings
for select to anon,authenticated
using(
 status='active'
 or seller_id=(select auth.uid())
 or public.is_app_admin()
 or exists(select 1 from public.conversations c where c.listing_id=id
   and (select auth.uid()) in(c.buyer_id,c.seller_id))
 or exists(select 1 from public.conversation_listings cl join public.conversations c on c.id=cl.conversation_id
   where cl.listing_id=id and (select auth.uid()) in(c.buyer_id,c.seller_id))
);

-- The old per-listing uniqueness rule conflicts with one shared buyer/seller thread.
alter table public.conversations drop constraint if exists conversations_one_buyer_per_listing;

-- The shared buyer/seller thread must follow the product the buyer most
-- recently selected. Keep the product context current when reusing the thread.
create or replace function public.start_listing_conversation(p_listing_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid();
 v_item public.listings%rowtype;
 v_conversation_id uuid;
begin
 if v_actor is null then raise exception 'Sign in to contact this seller.'; end if;
 if not exists(select 1 from auth.users u where u.id=v_actor and u.email_confirmed_at is not null) then
  raise exception 'Confirm your email before sending a message.';
 end if;
 select l.* into v_item from public.listings l where l.id=p_listing_id for share;
 if not found or v_item.status<>'active' then raise exception 'This product is no longer available for new conversations.'; end if;
 if v_item.seller_id=v_actor then raise exception 'You cannot message yourself about your own product.'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_actor::text||':'||v_item.seller_id::text,0));
 select c.id into v_conversation_id from public.conversations c
 where c.buyer_id=v_actor and c.seller_id=v_item.seller_id
 order by c.created_at asc,c.id asc limit 1 for update;
 if v_conversation_id is null then
  insert into public.conversations(listing_id,buyer_id,seller_id,buyer_last_read_at,last_message_at)
  values(p_listing_id,v_actor,v_item.seller_id,now(),null)
  returning id into v_conversation_id;
 else
  update public.conversations c set listing_id=p_listing_id,buyer_deleted_at=null,seller_deleted_at=null,updated_at=now()
  where c.id=v_conversation_id;
 end if;
 insert into public.conversation_listings(conversation_id,listing_id,added_by)
 values(v_conversation_id,p_listing_id,v_actor)
 on conflict on constraint conversation_listings_pkey do nothing;
 return v_conversation_id;
end;
$$;
revoke all on function public.start_listing_conversation(uuid) from public,anon;
grant execute on function public.start_listing_conversation(uuid) to authenticated;

-- One buyer/seller thread may contain separate sale arrangements for multiple
-- listings. The listing-level unique index remains the reservation guard.
drop index if exists public.marketplace_transactions_one_active_conversation_idx;
create index if not exists marketplace_transactions_conversation_activity_idx
 on public.marketplace_transactions(conversation_id,created_at desc);

create or replace function public.get_conversation_listing_context(p_conversation_id uuid)
returns table(listing_title text,listing_type text,listing_status text,listing_seller_id uuid)
language sql stable security definer set search_path='' as $$
 select l.title,l.listing_type,l.status,l.seller_id
 from public.conversations c join public.listings l on l.id=c.listing_id
 where c.id=p_conversation_id and (select auth.uid()) in(c.buyer_id,c.seller_id);
$$;
revoke all on function public.get_conversation_listing_context(uuid) from public,anon;
grant execute on function public.get_conversation_listing_context(uuid) to authenticated;

-- A conversation is only an enquiry. Only the seller's explicit action reserves
-- an active sale listing and creates the transaction.
create or replace function public.start_sale_transaction(p_conversation_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); conv public.conversations%rowtype; item public.listings%rowtype; transaction_id uuid;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 select * into conv from public.conversations where id=p_conversation_id for update;
 if not found or conv.seller_id<>actor then raise exception 'Only the seller can reserve a product for this buyer.'; end if;
 select * into item from public.listings where id=conv.listing_id for update;
 if not found or item.seller_id<>actor or item.listing_type<>'sale' then raise exception 'This sale listing could not be found.'; end if;
 if exists(select 1 from public.user_blocks b where
  (b.blocker_id=conv.buyer_id and b.blocked_user_id=conv.seller_id)
  or (b.blocker_id=conv.seller_id and b.blocked_user_id=conv.buyer_id)) then
  raise exception 'This sale cannot be started because messaging is blocked between these accounts.';
 end if;
 select id into transaction_id from public.marketplace_transactions
 where listing_id=item.id and status<>'cancelled' order by created_at desc limit 1;
 if transaction_id is not null then
  if exists(select 1 from public.marketplace_transactions where id=transaction_id and conversation_id=conv.id) then
   return transaction_id;
  end if;
  raise exception 'This product is already reserved for another buyer.';
 end if;
 if item.status<>'active' then raise exception 'This product is not available to reserve. Refresh the listing to check its status.'; end if;
 update public.listings set status='reserved' where id=item.id;
 insert into public.marketplace_transactions(listing_id,listing_title,listing_image_url,item_location,conversation_id,buyer_id,seller_id,amount_kes)
 values(item.id,item.title,item.image_urls[1],item.item_location,conv.id,conv.buyer_id,conv.seller_id,item.price_kes)
 returning id into transaction_id;
 update public.marketplace_transactions set connection_fee_unlocked_at=(
  select p.paid_at from public.connection_fee_payments p
  where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id and p.seller_id=conv.seller_id and p.status='paid'
  order by p.paid_at desc limit 1
 ) where id=transaction_id;
 perform public.create_notification(conv.buyer_id,'system','Product reserved for you',
  'The seller reserved '||item.title||' for you. Open the sale handover to choose collection or optional delivery.',
  '/account/transactions/'||transaction_id::text,'marketplace_transaction',transaction_id,actor);
 return transaction_id;
end;
$$;
revoke all on function public.start_sale_transaction(uuid) from public,anon;
grant execute on function public.start_sale_transaction(uuid) to authenticated;

-- Preserve the latest delivery quote, buyer payment and seller package-readiness
-- workflow, but keep its paid-fee lookup working after the conversation is deleted.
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
  if t.connection_fee_unlocked_at is null then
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

-- Delete chat data and notifications for both members while retaining separate
-- transaction, exchange and connection-fee history with conversation_id=NULL.
create or replace function public.delete_conversation_permanently(p_conversation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;
 if not exists(select 1 from public.conversations c where c.id=p_conversation_id
   and auth.uid() in(c.buyer_id,c.seller_id)) then raise exception 'Conversation not found.'; end if;
 delete from storage.objects where bucket_id='conversation-images'
  and (storage.foldername(name))[1]=p_conversation_id::text;
 delete from public.notifications where entity_type='conversation' and entity_id=p_conversation_id;
 delete from public.conversations where id=p_conversation_id;
end;
$$;
revoke all on function public.delete_conversation_permanently(uuid) from public,anon;
grant execute on function public.delete_conversation_permanently(uuid) to authenticated;

create or replace function public.delete_all_conversations()
returns integer language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;
 delete from storage.objects where bucket_id='conversation-images'
  and (storage.foldername(name))[1] in(select c.id::text from public.conversations c where auth.uid() in(c.buyer_id,c.seller_id));
 delete from public.notifications where entity_type='conversation' and entity_id in(
  select c.id from public.conversations c where auth.uid() in(c.buyer_id,c.seller_id));
 delete from public.conversations c where auth.uid() in(c.buyer_id,c.seller_id);
 get diagnostics removed=row_count;
 return removed;
end;
$$;
revoke all on function public.delete_all_conversations() from public,anon;
grant execute on function public.delete_all_conversations() to authenticated;
