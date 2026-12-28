-- Keep one private conversation per buyer/seller pair while retaining every product discussed.
create table if not exists public.conversation_listings (
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 added_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 primary key(conversation_id,listing_id)
);
alter table public.conversation_listings enable row level security;
grant select on public.conversation_listings to authenticated;
drop policy if exists "Conversation members view linked products" on public.conversation_listings;
create policy "Conversation members view linked products"
on public.conversation_listings for select to authenticated
using (exists(
 select 1 from public.conversations c
 where c.id=conversation_id and auth.uid() in(c.buyer_id,c.seller_id)
));
revoke insert,update,delete on public.conversation_listings from anon,authenticated;

-- Backfill each existing thread's original product.
insert into public.conversation_listings(conversation_id,listing_id,added_by)
select id,listing_id,buyer_id from public.conversations
on conflict do nothing;

-- Consolidate historic duplicate threads into the oldest thread for each pair.
-- Messages and message notifications move; old conversation rows remain as hidden
-- records so existing transaction references are not broken.
create temporary table _conversation_pair_merge as
select id as duplicate_id,
 first_value(id) over(partition by buyer_id,seller_id order by created_at asc,id asc) as canonical_id
from public.conversations;
insert into public.conversation_listings(conversation_id,listing_id,added_by)
select m.canonical_id,cl.listing_id,cl.added_by
from _conversation_pair_merge m
join public.conversation_listings cl on cl.conversation_id=m.duplicate_id
where m.duplicate_id<>m.canonical_id
on conflict do nothing;

-- Preserve an existing successful connection-fee unlock when duplicate threads merge.
with fee_candidates as (
 select p.id,m.canonical_id,
  row_number() over(partition by p.buyer_id,m.canonical_id,
   case when p.status='paid' then 'paid' when p.status in ('pending','initiated') then 'open' else p.status end
   order by p.created_at desc,p.id desc) as rn
 from public.connection_fee_payments p
 join _conversation_pair_merge m on m.duplicate_id=p.conversation_id
 where m.duplicate_id<>m.canonical_id
)
update public.connection_fee_payments p
set conversation_id=f.canonical_id
from fee_candidates f
where p.id=f.id and f.rn=1
 and not exists(
  select 1 from public.connection_fee_payments existing
  where existing.conversation_id=f.canonical_id and existing.buyer_id=p.buyer_id
   and ((p.status='paid' and existing.status='paid')
    or (p.status in ('pending','initiated') and existing.status in ('pending','initiated')))
 );
update public.messages msg
set conversation_id=m.canonical_id
from _conversation_pair_merge m
where msg.conversation_id=m.duplicate_id and m.duplicate_id<>m.canonical_id;
update public.notifications n
set entity_id=m.canonical_id,href='/account/messages/'||m.canonical_id::text
from _conversation_pair_merge m
where n.entity_type='conversation' and n.type='message_received'
 and n.entity_id=m.duplicate_id and m.duplicate_id<>m.canonical_id;
with latest as (
 select distinct on (conversation_id) conversation_id,body,created_at,sender_id
 from public.messages order by conversation_id,created_at desc,id desc
)
update public.conversations c
set last_message_preview=left(latest.body,160),
 last_message_at=latest.created_at,
 last_message_sender_id=latest.sender_id,
 updated_at=now()
from latest
where latest.conversation_id=c.id;
update public.conversations c
set buyer_deleted_at=coalesce(c.buyer_deleted_at,now()),
 seller_deleted_at=coalesce(c.seller_deleted_at,now())
from _conversation_pair_merge m
where c.id=m.duplicate_id and m.duplicate_id<>m.canonical_id;

-- One conversation per pair. Advisory locking serializes simultaneous opens
-- from multiple products, tabs and devices.
create index if not exists conversation_listings_listing_idx on public.conversation_listings(listing_id,conversation_id);
create unique index if not exists conversations_one_visible_per_pair_idx
 on public.conversations(buyer_id,seller_id)
 where buyer_deleted_at is null and seller_deleted_at is null;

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
 if actor is null then raise exception 'Sign in to contact this seller.'; end if;
 if not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null) then
  raise exception 'Confirm your email before sending a message.';
 end if;
 select * into item from public.listings where id=p_listing_id for share;
 if not found or item.status<>'active' then
  raise exception 'This product is no longer available for new conversations.';
 end if;
 if item.seller_id=actor then raise exception 'You cannot message yourself about your own product.'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text||':'||item.seller_id::text,0));
 select c.id into conversation_id
 from public.conversations c
 where c.buyer_id=actor and c.seller_id=item.seller_id
 order by c.created_at asc,c.id asc
 limit 1
 for update;
 if conversation_id is null then
  insert into public.conversations(listing_id,buyer_id,seller_id,buyer_last_read_at,last_message_at)
  values(p_listing_id,actor,item.seller_id,now(),null)
  returning id into conversation_id;
 else
  update public.conversations set buyer_deleted_at=null,seller_deleted_at=null,updated_at=now()
  where id=conversation_id;
 end if;
 insert into public.conversation_listings(conversation_id,listing_id,added_by)
 values(conversation_id,p_listing_id,actor)
 on conflict(conversation_id,listing_id) do nothing;
 return conversation_id;
end;
$$;
revoke all on function public.start_listing_conversation(uuid) from public,anon;
grant execute on function public.start_listing_conversation(uuid) to authenticated;

-- Existing conversation participants can view inactive products linked to their thread.
drop policy if exists "Public can view active listings" on public.listings;
create policy "Public can view active listings" on public.listings
for select to anon,authenticated
using (
 status='active'
 or seller_id=(select auth.uid())
 or public.is_app_admin()
 or exists(select 1 from public.conversation_listings cl join public.conversations c on c.id=cl.conversation_id
   where cl.listing_id=id and (select auth.uid()) in(c.buyer_id,c.seller_id))
 or exists(select 1 from public.conversations c
   where c.listing_id=id and (select auth.uid()) in(c.buyer_id,c.seller_id))
);

comment on table public.conversation_listings is
 'Products discussed within a single private buyer/seller conversation.';

drop table if exists _conversation_pair_merge;
