-- Fix the PL/pgSQL variable/column collision in the listing conversation RPC.
-- A hidden conversation remains available for reuse; deleting it only hides it
-- from that member's inbox and does not delete or damage other conversations.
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
  update public.conversations c set buyer_deleted_at=null,seller_deleted_at=null,updated_at=now()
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

-- Badges count only completed, mutually confirmed sales and exchanges.
-- Listings, chats, payment claims, cancelled records and disputes never count.
create or replace function public.get_member_activity_badges(p_user_id uuid)
returns table(badge_key text,badge_label text,badge_description text,completed_count bigint)
language sql stable security definer set search_path='' as $$
 with completed_sales as (
  select t.buyer_id,t.seller_id from public.marketplace_transactions t
  where t.status='completed' and t.payment_status='confirmed' and t.handover_status='completed'
   and t.buyer_handover_confirmed_at is not null and t.seller_handover_confirmed_at is not null
 ),
 completed_exchanges as (
  select h.buyer_id,h.seller_id from public.exchange_handoffs h
  where h.status='completed' and h.buyer_confirmed_at is not null and h.seller_confirmed_at is not null
 ),
 all_completed as (
  select buyer_id,seller_id from completed_sales
  union all select buyer_id,seller_id from completed_exchanges
 ),
 stats as (
  select count(*) filter(where seller_id=p_user_id)::bigint seller_count,
         count(*) filter(where buyer_id=p_user_id)::bigint buyer_count
  from all_completed
 )
 select 'seller_activity'::text,
  case when seller_count>=25 then 'Power Seller' when seller_count>=10 then 'Experienced Seller' else 'Active Seller' end,
  'Earned through completed sales and exchanges confirmed by both people.'::text,seller_count
 from stats where seller_count>=3
 union all
 select 'buyer_activity'::text,
  case when buyer_count>=25 then 'Frequent Buyer' when buyer_count>=10 then 'Regular Buyer' else 'Active Buyer' end,
  'Earned through completed purchases and exchanges confirmed by both people.'::text,buyer_count
 from stats where buyer_count>=3
 union all
 select 'marketplace_all_rounder'::text,'Marketplace All-Rounder'::text,
  'At least five completed activities as both a buyer and a seller.'::text,(seller_count+buyer_count)::bigint
 from stats where seller_count>=5 and buyer_count>=5;
$$;
revoke all on function public.get_member_activity_badges(uuid) from public;
grant execute on function public.get_member_activity_badges(uuid) to anon,authenticated;
comment on function public.get_member_activity_badges(uuid) is
 'Returns privacy-safe milestone badges based only on completed, mutually confirmed marketplace transactions.';
