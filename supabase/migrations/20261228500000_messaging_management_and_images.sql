-- Per-member inbox deletion, message editing/removal and private image attachments.
alter table public.conversations
  add column if not exists buyer_deleted_at timestamptz,
  add column if not exists seller_deleted_at timestamptz;

alter table public.messages
  add column if not exists edited_at timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null,
  add column if not exists attachment_path text;

alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_or_image_check
  check (
    (deleted_at is not null and char_length(body) between 1 and 2000)
    or
    (deleted_at is null and (char_length(trim(body)) between 1 and 2000 or attachment_path is not null))
  );

create index if not exists conversations_buyer_visible_idx
  on public.conversations(buyer_id,buyer_deleted_at,last_message_at desc);
create index if not exists conversations_seller_visible_idx
  on public.conversations(seller_id,seller_deleted_at,last_message_at desc);

-- Private images: only conversation participants can read; files are never public.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('conversation-images','conversation-images',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Conversation members upload their own images" on storage.objects;
create policy "Conversation members upload their own images"
on storage.objects for insert to authenticated
with check (
 bucket_id='conversation-images'
 and (storage.foldername(name))[1] in (
  select c.id::text from public.conversations c
  where auth.uid() in(c.buyer_id,c.seller_id)
 )
 and (storage.foldername(name))[2]=auth.uid()::text
);
drop policy if exists "Conversation members read images" on storage.objects;
create policy "Conversation members read images"
on storage.objects for select to authenticated
using (
 bucket_id='conversation-images'
 and (storage.foldername(name))[1] in (
  select c.id::text from public.conversations c
  where auth.uid() in(c.buyer_id,c.seller_id)
 )
);
drop policy if exists "Owners delete their conversation images" on storage.objects;
create policy "Owners delete their conversation images"
on storage.objects for delete to authenticated
using (
 bucket_id='conversation-images'
 and (storage.foldername(name))[2]=auth.uid()::text
);

create or replace function public.hide_conversation(p_conversation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;
 update public.conversations
 set buyer_deleted_at=case when buyer_id=auth.uid() then now() else buyer_deleted_at end,
     seller_deleted_at=case when seller_id=auth.uid() then now() else seller_deleted_at end
 where id=p_conversation_id and auth.uid() in(buyer_id,seller_id);
 if not found then raise exception 'Conversation not found.'; end if;
end; $$;
revoke all on function public.hide_conversation(uuid) from public,anon;
grant execute on function public.hide_conversation(uuid) to authenticated;

create or replace function public.hide_all_conversations()
returns integer language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;
 update public.conversations
 set buyer_deleted_at=case when buyer_id=auth.uid() then now() else buyer_deleted_at end,
     seller_deleted_at=case when seller_id=auth.uid() then now() else seller_deleted_at end
 where auth.uid() in(buyer_id,seller_id);
 get diagnostics changed=row_count;
 return changed;
end; $$;
revoke all on function public.hide_all_conversations() from public,anon;
grant execute on function public.hide_all_conversations() to authenticated;

create or replace function public.edit_conversation_message(p_message_id uuid,p_body text)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); msg public.messages%rowtype;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 if char_length(trim(coalesce(p_body,'')))<1 or char_length(trim(p_body))>2000 then
  raise exception 'Messages must be between 1 and 2,000 characters.';
 end if;
 select * into msg from public.messages where id=p_message_id for update;
 if not found or msg.sender_id<>actor then raise exception 'You can only edit your own messages.'; end if;
 if msg.deleted_at is not null then raise exception 'Deleted messages cannot be edited.'; end if;
 if msg.attachment_path is not null then raise exception 'Image messages cannot be edited.'; end if;
 if msg.created_at<now()-interval '15 minutes' then raise exception 'Messages can only be edited for 15 minutes after sending.'; end if;
 update public.messages set body=trim(p_body),edited_at=now() where id=p_message_id;
 update public.conversations c
 set last_message_preview=left(trim(p_body),160)
 where c.id=msg.conversation_id
 and c.last_message_at=msg.created_at
 and c.last_message_sender_id=actor;
end; $$;
revoke all on function public.edit_conversation_message(uuid,text) from public,anon;
grant execute on function public.edit_conversation_message(uuid,text) to authenticated;

create or replace function public.delete_conversation_message(p_message_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); msg public.messages%rowtype;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 select * into msg from public.messages where id=p_message_id for update;
 if not found or msg.sender_id<>actor then raise exception 'You can only delete your own messages.'; end if;
 if msg.deleted_at is not null then return; end if;
 update public.messages set body='This message was deleted',attachment_path=null,deleted_at=now(),deleted_by=actor where id=p_message_id;
 update public.conversations c
 set last_message_preview='This message was deleted'
 where c.id=msg.conversation_id and c.last_message_at=msg.created_at and c.last_message_sender_id=actor;
end; $$;
revoke all on function public.delete_conversation_message(uuid) from public,anon;
grant execute on function public.delete_conversation_message(uuid) to authenticated;

create or replace function public.send_conversation_image(p_conversation_id uuid,p_storage_path text,p_client_message_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); conv public.conversations%rowtype; message_id uuid;
begin
 if actor is null then raise exception 'Sign in to send an image.'; end if;
 select * into conv from public.conversations where id=p_conversation_id for update;
 if not found or actor not in(conv.buyer_id,conv.seller_id) then raise exception 'Conversation not found.'; end if;
 if exists(select 1 from public.user_blocks b where
  (b.blocker_id=actor and b.blocked_user_id=case when actor=conv.buyer_id then conv.seller_id else conv.buyer_id end)
  or (b.blocker_id=case when actor=conv.buyer_id then conv.seller_id else conv.buyer_id end and b.blocked_user_id=actor)
 ) then raise exception 'You cannot send images in this conversation.'; end if;
 if p_storage_path not like conv.id::text||'/'||actor::text||'/%' then raise exception 'Invalid image location.'; end if;
 if not exists(select 1 from storage.objects where bucket_id='conversation-images' and name=p_storage_path and owner_id=actor::text) then raise exception 'Image upload was not found.'; end if;
 if p_client_message_id is null then raise exception 'Message reference is required.'; end if;
 select id into message_id from public.messages where sender_id=actor and client_message_id=p_client_message_id;
 if message_id is not null then return message_id; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 if (select count(*) from public.messages where sender_id=actor and created_at>now()-interval '1 minute')>=20 then raise exception 'You are sending messages too quickly. Please wait a moment.'; end if;
 insert into public.messages(conversation_id,sender_id,client_message_id,body,attachment_path)
 values(conv.id,actor,p_client_message_id,'Photo',p_storage_path) returning id into message_id;
 update public.conversations set last_message_preview='Photo',last_message_at=now(),last_message_sender_id=actor,updated_at=now(),
 buyer_last_read_at=case when actor=conv.buyer_id then now() else null end,
 seller_last_read_at=case when actor=conv.seller_id then now() else null end,
 buyer_deleted_at=null,seller_deleted_at=null
 where id=conv.id;
 return message_id;
end; $$;
revoke all on function public.send_conversation_image(uuid,text,uuid) from public,anon;
grant execute on function public.send_conversation_image(uuid,text,uuid) to authenticated;

-- A new message restores the thread to both members' inboxes.
create or replace function public.send_conversation_message(p_conversation_id uuid,p_body text,p_client_message_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); conv public.conversations%rowtype; message_id uuid; clean_body text:=trim(coalesce(p_body,''));
begin
 if actor is null then raise exception 'Sign in to send a message.'; end if;
 if char_length(clean_body)<1 or char_length(clean_body)>2000 then raise exception 'Messages must be between 1 and 2,000 characters.'; end if;
 if p_client_message_id is null then raise exception 'Message reference is required.'; end if;
 select * into conv from public.conversations where id=p_conversation_id for update;
 if not found or actor not in(conv.buyer_id,conv.seller_id) then raise exception 'Conversation not found.'; end if;
 if exists(select 1 from public.user_blocks b where
  (b.blocker_id=actor and b.blocked_user_id=case when actor=conv.buyer_id then conv.seller_id else conv.buyer_id end)
  or (b.blocker_id=case when actor=conv.buyer_id then conv.seller_id else conv.buyer_id end and b.blocked_user_id=actor)
 ) then raise exception 'You cannot send messages in this conversation.'; end if;
 select id into message_id from public.messages where sender_id=actor and client_message_id=p_client_message_id;
 if message_id is not null then return message_id; end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 if (select count(*) from public.messages where sender_id=actor and created_at>now()-interval '1 minute')>=20 then raise exception 'You are sending messages too quickly. Please wait a moment.'; end if;
 insert into public.messages(conversation_id,sender_id,client_message_id,body) values(conv.id,actor,p_client_message_id,clean_body) returning id into message_id;
 update public.conversations set last_message_preview=left(clean_body,160),last_message_at=now(),last_message_sender_id=actor,updated_at=now(),
 buyer_last_read_at=case when actor=conv.buyer_id then now() else null end,
 seller_last_read_at=case when actor=conv.seller_id then now() else null end,
 buyer_deleted_at=null,seller_deleted_at=null
 where id=conv.id;
 return message_id;
end; $$;
revoke all on function public.send_conversation_message(uuid,text,uuid) from public,anon;
grant execute on function public.send_conversation_message(uuid,text,uuid) to authenticated;

comment on column public.conversations.buyer_deleted_at is 'Buyer-only inbox hide timestamp; does not delete the shared thread.';
comment on column public.conversations.seller_deleted_at is 'Seller-only inbox hide timestamp; does not delete the shared thread.';
comment on column public.messages.attachment_path is 'Private conversation-images storage object path; issue short-lived signed URLs to participants only.';
