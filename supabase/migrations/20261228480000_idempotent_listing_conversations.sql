-- Make opening a buyer/listing conversation idempotent even if a deployment
-- is missing the original unique constraint or multiple requests arrive together.
create or replace function public.start_listing_conversation(p_listing_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
 actor uuid:=auth.uid();
 item public.listings%rowtype;
 conversation_id uuid;
begin
 if actor is null then
  raise exception 'Sign in to contact this seller.';
 end if;

 if not exists(
  select 1 from auth.users u
  where u.id=actor and u.email_confirmed_at is not null
 ) then
  raise exception 'Confirm your email before sending a message.';
 end if;

 -- Serialize requests for the same buyer and listing across tabs/devices.
 perform pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtextextended(actor::text||':'||p_listing_id::text,0)
 );

 -- Reuse the existing thread before checking listing availability. This lets
 -- a buyer return to their conversation after the seller reserves the item.
 select c.id into conversation_id
 from public.conversations c
 where c.listing_id=p_listing_id and c.buyer_id=actor
 order by c.created_at asc, c.id asc
 limit 1;

 if conversation_id is not null then
  return conversation_id;
 end if;

 select * into item
 from public.listings
 where id=p_listing_id
 for share;

 if not found or item.status<>'active' then
  raise exception 'This product is no longer available for new conversations.';
 end if;

 if item.seller_id=actor then
  raise exception 'You cannot message yourself about your own product.';
 end if;

 insert into public.conversations(
  listing_id,buyer_id,seller_id,buyer_last_read_at,last_message_at
 )
 values(p_listing_id,actor,item.seller_id,now(),null)
 on conflict(listing_id,buyer_id)
 do update set updated_at=public.conversations.updated_at
 returning id into conversation_id;

 return conversation_id;
end;
$$;

revoke all on function public.start_listing_conversation(uuid) from public,anon;
grant execute on function public.start_listing_conversation(uuid) to authenticated;

comment on function public.start_listing_conversation(uuid) is
 'Returns the single existing buyer/listing conversation, or creates it once under an advisory transaction lock.';
