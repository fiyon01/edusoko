-- EduSoko private, listing-specific buyer/seller messaging.
create table if not exists public.conversations (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.listings(id) on delete cascade,
 buyer_id uuid not null references auth.users(id) on delete cascade,
 seller_id uuid not null references auth.users(id) on delete cascade,
 last_message_preview text not null default '',
 last_message_at timestamptz,
 buyer_last_read_at timestamptz,
 seller_last_read_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint conversations_not_self check (buyer_id <> seller_id),
 constraint conversations_one_buyer_per_listing unique(listing_id,buyer_id)
);
create index if not exists conversations_buyer_activity_idx on public.conversations(buyer_id,last_message_at desc nulls last);
create index if not exists conversations_seller_activity_idx on public.conversations(seller_id,last_message_at desc nulls last);
create table if not exists public.messages (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references public.conversations(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 client_message_id uuid not null,
 body text not null check(char_length(trim(body)) between 1 and 2000),
 created_at timestamptz not null default now(),
 constraint messages_sender_client_id_unique unique(sender_id,client_message_id)
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id,created_at asc);
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
grant select on public.conversations,public.messages to authenticated;
revoke insert,update,delete on public.conversations from anon,authenticated;
revoke insert,update,delete on public.messages from anon,authenticated;
drop policy if exists "Conversation participants can read" on public.conversations;
create policy "Conversation participants can read" on public.conversations for select to authenticated
using ((select auth.uid()) in (buyer_id,seller_id));
drop policy if exists "Conversation participants can read messages" on public.messages;
create policy "Conversation participants can read messages" on public.messages for select to authenticated
using (exists(select 1 from public.conversations c where c.id=conversation_id and (select auth.uid()) in(c.buyer_id,c.seller_id)));

create or replace function public.start_listing_conversation(p_listing_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.listings%rowtype; conversation_id uuid;
begin
 if actor is null then raise exception 'Sign in to contact this seller.'; end if;
 select * into item from public.listings where id=p_listing_id;
 if not found or item.status<>'active' then raise exception 'This product is no longer available.'; end if;
 if item.seller_id=actor then raise exception 'You cannot message yourself about your own product.'; end if;
 if not exists(select 1 from auth.users u where u.id=actor and u.email_confirmed_at is not null) then raise exception 'Confirm your email before sending a message.'; end if;
 insert into public.conversations(listing_id,buyer_id,seller_id,buyer_last_read_at,last_message_at)
 values(p_listing_id,actor,item.seller_id,now(),null)
 on conflict(listing_id,buyer_id) do update set updated_at=now()
 returning id into conversation_id;
 return conversation_id;
end; $$;
revoke all on function public.start_listing_conversation(uuid) from public,anon;
grant execute on function public.start_listing_conversation(uuid) to authenticated;

create or replace function public.send_conversation_message(p_conversation_id uuid,p_body text,p_client_message_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); conv public.conversations%rowtype; message_id uuid; clean_body text:=trim(coalesce(p_body,''));
begin
 if actor is null then raise exception 'Sign in to send a message.'; end if;
 if char_length(clean_body)<1 or char_length(clean_body)>2000 then raise exception 'Messages must be between 1 and 2,000 characters.'; end if;
 if p_client_message_id is null then raise exception 'Message reference is required.'; end if;
 select * into conv from public.conversations where id=p_conversation_id for update;
 if not found or actor not in(conv.buyer_id,conv.seller_id) then raise exception 'Conversation not found.'; end if;
 if exists(select 1 from public.messages where sender_id=actor and client_message_id=p_client_message_id) then
  select id into message_id from public.messages where sender_id=actor and client_message_id=p_client_message_id;
  return message_id;
 end if;
 insert into public.messages(conversation_id,sender_id,client_message_id,body)
 values(conv.id,actor,p_client_message_id,clean_body) returning id into message_id;
 update public.conversations set
  last_message_preview=left(clean_body,160),last_message_at=now(),updated_at=now(),
  buyer_last_read_at=case when actor=conv.buyer_id then now() else buyer_last_read_at end,
  seller_last_read_at=case when actor=conv.seller_id then now() else seller_last_read_at end
 where id=conv.id;
 return message_id;
end; $$;
revoke all on function public.send_conversation_message(uuid,text,uuid) from public,anon;
grant execute on function public.send_conversation_message(uuid,text,uuid) to authenticated;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 update public.conversations set
  buyer_last_read_at=case when buyer_id=(select auth.uid()) then now() else buyer_last_read_at end,
  seller_last_read_at=case when seller_id=(select auth.uid()) then now() else seller_last_read_at end
 where id=p_conversation_id and (buyer_id=(select auth.uid()) or seller_id=(select auth.uid()));
 if not found then raise exception 'Conversation not found.'; end if;
end; $$;
revoke all on function public.mark_conversation_read(uuid) from public,anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

create or replace function public.notify_new_message()
returns trigger language plpgsql security definer set search_path='' as $$
declare conv public.conversations%rowtype; recipient uuid;
begin
 select * into conv from public.conversations where id=new.conversation_id;
 recipient:=case when new.sender_id=conv.buyer_id then conv.seller_id else conv.buyer_id end;
 perform public.create_notification(recipient,'message_received','New message',
  left(new.body,120),'/account/messages/'||conv.id::text,'conversation',conv.id,new.sender_id);
 return new;
end; $$;
drop trigger if exists messages_notify_recipient on public.messages;
create trigger messages_notify_recipient after insert on public.messages for each row execute function public.notify_new_message();

do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='messages') then alter publication supabase_realtime add table public.messages; end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='conversations') then alter publication supabase_realtime add table public.conversations; end if;
end $$;
comment on table public.conversations is 'Private one-to-one buyer/seller conversations attached to a marketplace product.';
comment on table public.messages is 'Private text messages; writes are accepted only through the authenticated idempotent send RPC.';
