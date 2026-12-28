-- Correct marketplace conversation, reservation and delivery lifecycle.
alter table public.marketplace_transactions alter column conversation_id drop not null;
alter table public.marketplace_transactions drop constraint if exists marketplace_transactions_conversation_id_fkey;
alter table public.marketplace_transactions add constraint marketplace_transactions_conversation_id_fkey
 foreign key(conversation_id) references public.conversations(id) on delete set null;
alter table public.exchange_handoffs alter column conversation_id drop not null;
alter table public.exchange_handoffs drop constraint if exists exchange_handoffs_conversation_id_fkey;
alter table public.exchange_handoffs add constraint exchange_handoffs_conversation_id_fkey
 foreign key(conversation_id) references public.conversations(id) on delete set null;
alter table public.connection_fee_payments alter column conversation_id drop not null;
alter table public.connection_fee_payments drop constraint if exists connection_fee_payments_conversation_id_fkey;
alter table public.connection_fee_payments add constraint connection_fee_payments_conversation_id_fkey
 foreign key(conversation_id) references public.conversations(id) on delete set null;

drop policy if exists "Public can view active listings" on public.listings;
create policy "Public can view active listings" on public.listings for select to anon,authenticated
using(status='active' or seller_id=(select auth.uid()) or public.is_app_admin()
 or exists(select 1 from public.conversations c where c.listing_id=id and (select auth.uid()) in(c.buyer_id,c.seller_id))
 or exists(select 1 from public.conversation_listings cl join public.conversations c on c.id=cl.conversation_id
   where cl.listing_id=id and (select auth.uid()) in(c.buyer_id,c.seller_id)));

create or replace function public.get_conversation_listing_context(p_conversation_id uuid)
returns table(listing_title text,listing_type text,listing_status text,listing_seller_id uuid)
language sql stable security definer set search_path='' as $$
 select l.title,l.listing_type,l.status,l.seller_id from public.conversations c
 join public.listings l on l.id=c.listing_id
 where c.id=p_conversation_id and (select auth.uid()) in(c.buyer_id,c.seller_id);
$$;
revoke all on function public.get_conversation_listing_context(uuid) from public,anon;
grant execute on function public.get_conversation_listing_context(uuid) to authenticated;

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
  if exists(select 1 from public.marketplace_transactions where id=transaction_id and conversation_id=conv.id) then return transaction_id; end if;
  raise exception 'This product is already reserved for another buyer.';
 end if;
 if item.status<>'active' then raise exception 'This product is not available to reserve. Refresh the listing to check its status.'; end if;
 update public.listings set status='reserved' where id=item.id;
 insert into public.marketplace_transactions(listing_id,listing_title,listing_image_url,item_location,conversation_id,buyer_id,seller_id,amount_kes)
 values(item.id,item.title,item.image_urls[1],item.item_location,conv.id,conv.buyer_id,conv.seller_id,item.price_kes)
 returning id into transaction_id;
 perform public.create_notification(conv.buyer_id,'system','Product reserved for you',
  'The seller reserved '||item.title||' for you. Open the sale handover to choose collection or optional delivery.',
  '/account/transactions/'||transaction_id::text,'marketplace_transaction',transaction_id,actor);
 return transaction_id;
end;
$$;
revoke all on function public.start_sale_transaction(uuid) from public,anon;
grant execute on function public.start_sale_transaction(uuid) to authenticated;

create or replace function public.request_transaction_delivery(
 p_transaction_id uuid,p_dropoff_address text,p_dropoff_landmark text default '',
 p_latitude double precision default null,p_longitude double precision default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.marketplace_transactions%rowtype; delivery_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;
 select * into t from public.marketplace_transactions where id=p_transaction_id for update;
 if not found or t.buyer_id<>auth.uid() then raise exception 'Only the buyer can request delivery.'; end if;
 if t.status in('completed','cancelled','disputed') then raise exception 'Delivery cannot be requested for this transaction.'; end if;
 if not exists(select 1 from public.connection_fee_payments p where p.listing_id=t.listing_id
   and p.buyer_id=t.buyer_id and p.seller_id=t.seller_id and p.status='paid') then
  raise exception 'Pay the KSh 50 connection fee before sharing a delivery location.';
 end if;
 if char_length(trim(coalesce(p_dropoff_address,'')))<4 or char_length(trim(p_dropoff_address))>240 then
  raise exception 'Enter a clear delivery address or location.';
 end if;
 if char_length(coalesce(p_dropoff_landmark,''))>240 then raise exception 'Landmark must be 240 characters or fewer.'; end if;
 if (p_latitude is null)<>(p_longitude is null) then raise exception 'Provide both map coordinates or leave both blank.'; end if;
 insert into public.delivery_requests(transaction_id,buyer_id,seller_id,status)
 values(t.id,t.buyer_id,t.seller_id,'requested')
 on conflict(transaction_id) do update set updated_at=now()
 where public.delivery_requests.status in('requested','awaiting_quote','quote_declined')
 returning id into delivery_id;
 if delivery_id is null then raise exception 'A delivery request already exists and can no longer be changed.'; end if;
 update public.delivery_requests set status='requested',quote_kes=null,quote_note='',quoted_by=null,quoted_at=null,
  buyer_quote_accepted_at=null,seller_quote_accepted_at=null,quote_payer='buyer',
  delivery_payment_status='unpaid',delivery_payment_reference=null,delivery_payment_paid_at=null where id=delivery_id;
 insert into public.delivery_locations(delivery_request_id,location_type,address_label,landmark,latitude,longitude,created_by)
 values(delivery_id,'dropoff',trim(p_dropoff_address),trim(coalesce(p_dropoff_landmark,'')),p_latitude,p_longitude,auth.uid())
 on conflict(delivery_request_id,location_type) do update set address_label=excluded.address_label,landmark=excluded.landmark,
  latitude=excluded.latitude,longitude=excluded.longitude,created_by=excluded.created_by;
 perform public.create_notification(t.seller_id,'system','Delivery requested',
  'The buyer requested optional motorcycle delivery. Add the pickup location so EduSoko can prepare a manual quote.',
  '/account/transactions/'||t.id::text,'delivery_request',delivery_id,t.buyer_id);
 return delivery_id;
end;
$$;
revoke all on function public.request_transaction_delivery(uuid,text,text,double precision,double precision) from public,anon;
grant execute on function public.request_transaction_delivery(uuid,text,text,double precision,double precision) to authenticated;

create or replace function public.respond_to_delivery_quote(p_delivery_request_id uuid,p_accept boolean)
returns text language plpgsql security definer set search_path='' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
 select * into d from public.delivery_requests where id=p_delivery_request_id for update;
 if not found or d.buyer_id<>auth.uid() then raise exception 'Only the buyer can accept or decline the delivery quote.'; end if;
 if d.status<>'quote_offered' then raise exception 'There is no delivery quote awaiting your response.'; end if;
 select * into t from public.marketplace_transactions where id=d.transaction_id;
 if not p_accept then
  update public.delivery_requests set status='quote_declined' where id=d.id;
  perform public.create_notification(d.seller_id,'system','Delivery quote declined',
   'The buyer declined the delivery quote. Self-collection remains available.',
   '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  return 'declined';
 end if;
 update public.delivery_requests set buyer_quote_accepted_at=coalesce(buyer_quote_accepted_at,now()),
  status='awaiting_payment' where id=d.id returning * into d;
 perform public.create_notification(d.seller_id,'system','Buyer accepted delivery quote',
  'The buyer accepted the KSh '||d.quote_kes::text||' delivery quote. The buyer is responsible for paying the delivery fee.',
  '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
 perform public.create_notification(d.buyer_id,'system','Delivery fee payment required',
  'You accepted the delivery quote. Pay the delivery fee by M-Pesa before a rider can be assigned.',
  '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
 return 'awaiting_payment';
end;
$$;
revoke all on function public.respond_to_delivery_quote(uuid,boolean) from public,anon;
grant execute on function public.respond_to_delivery_quote(uuid,boolean) to authenticated;

create or replace function public.confirm_paystack_platform_payment(p_reference text,p_amount_subunits integer,p_currency text)
returns text language plpgsql security definer set search_path='' as $$
declare a public.platform_payment_attempts%rowtype; updated_count integer;
begin
 if auth.role()<>'service_role' then raise exception 'Payment confirmation is restricted to the payment server.'; end if;
 select * into a from public.platform_payment_attempts where reference=p_reference for update;
 if not found then raise exception 'Payment reference not found.'; end if;
 if p_currency<>'KES' or p_amount_subunits<>a.amount_kes*100 then
  raise exception 'Verified Paystack amount or currency does not match the expected payment.';
 end if;
 if a.status='paid' then return 'already_paid'; end if;
 if a.status not in('pending','initiated') then raise exception 'This payment attempt is no longer payable.'; end if;
 if a.purpose='connection_fee' then
  update public.connection_fee_payments set status='paid',provider='paystack',paystack_reference=a.reference,
   result_code='0',result_description='Paystack charge.success verified',paid_at=now(),updated_at=now()
  where id=a.connection_fee_payment_id and status in('pending','initiated');
  get diagnostics updated_count=row_count;
  if updated_count=0 and not exists(select 1 from public.connection_fee_payments where id=a.connection_fee_payment_id and status='paid') then
   raise exception 'Connection fee payment record could not be confirmed.';
  end if;
 else
  update public.delivery_requests set delivery_payment_status='paid',delivery_payment_reference=a.reference,
   delivery_payment_paid_at=now(),status='ready_for_assignment',updated_at=now()
  where id=a.delivery_request_id and status='awaiting_payment' and quote_kes=a.amount_kes
   and buyer_quote_accepted_at is not null and buyer_id=a.payer_id;
  get diagnostics updated_count=row_count;
  if updated_count=0 and not exists(select 1 from public.delivery_requests where id=a.delivery_request_id
   and delivery_payment_status='paid' and delivery_payment_reference=a.reference and status='ready_for_assignment') then
   raise exception 'Delivery is no longer awaiting this payment.';
  end if;
 end if;
 update public.platform_payment_attempts set status='paid',paid_at=now(),updated_at=now(),
  provider_message='Paystack charge.success verified' where id=a.id;
 return 'paid';
end;
$$;
revoke all on function public.confirm_paystack_platform_payment(text,integer,text) from public,anon,authenticated;
grant execute on function public.confirm_paystack_platform_payment(text,integer,text) to service_role;

create or replace function public.guard_delivery_requires_product_payment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status in('rider_assigned','picked_up','in_transit','delivered')
 and not exists(select 1 from public.marketplace_transactions t where t.id=new.transaction_id and t.payment_status='confirmed') then
  raise exception 'The seller must confirm receiving the product payment before rider assignment.';
 end if;
 return new;
end;
$$;
drop trigger if exists delivery_requires_product_payment on public.delivery_requests;
create trigger delivery_requires_product_payment before update of status on public.delivery_requests
for each row execute function public.guard_delivery_requires_product_payment();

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


-- Admin quotes are always buyer-paid; only the buyer is asked to decide.
create or replace function public.admin_quote_delivery(
 p_delivery_request_id uuid,p_quote_kes integer,p_quote_payer text,p_quote_note text default ''
)
returns void language plpgsql security definer set search_path='' as $$
declare d public.delivery_requests%rowtype; t public.marketplace_transactions%rowtype;
begin
 if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
 if p_quote_kes is null or p_quote_kes<1 or p_quote_kes>100000 then raise exception 'Enter a valid delivery quote.'; end if;
 if p_quote_payer<>'buyer' then raise exception 'The buyer is responsible for paying the delivery fee.'; end if;
 if char_length(coalesce(p_quote_note,''))>500 then raise exception 'Quote note must be 500 characters or fewer.'; end if;
 select * into d from public.delivery_requests where id=p_delivery_request_id for update;
 if not found or d.status not in('awaiting_quote','quote_offered') then raise exception 'This delivery is not ready for a quote.'; end if;
 if not exists(select 1 from public.delivery_locations where delivery_request_id=d.id and location_type='pickup')
 or not exists(select 1 from public.delivery_locations where delivery_request_id=d.id and location_type='dropoff') then
  raise exception 'Both pickup and delivery locations are required before quoting.';
 end if;
 update public.delivery_requests set status='quote_offered',quote_kes=p_quote_kes,quote_payer='buyer',
  quote_note=trim(coalesce(p_quote_note,'')),quoted_by=auth.uid(),quoted_at=now(),
  buyer_quote_accepted_at=null,seller_quote_accepted_at=null,delivery_payment_status='unpaid',
  delivery_payment_reference=null,delivery_payment_paid_at=null where id=d.id;
 select * into t from public.marketplace_transactions where id=d.transaction_id;
 perform public.create_notification(d.buyer_id,'system','Delivery quote ready',
  'EduSoko quoted KSh '||p_quote_kes::text||'. You can accept or decline; you alone pay the delivery fee.',
  '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
 perform public.create_notification(d.seller_id,'system','Delivery quote ready',
  'EduSoko sent the delivery quote to the buyer. The buyer decides whether to accept and pays the delivery fee.',
  '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
end;
$$;
revoke all on function public.admin_quote_delivery(uuid,integer,text,text) from public,anon;
grant execute on function public.admin_quote_delivery(uuid,integer,text,text) to authenticated;
