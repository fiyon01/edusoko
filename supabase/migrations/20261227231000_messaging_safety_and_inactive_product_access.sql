-- Let existing conversation participants revisit an item after reservation/completion.
drop policy if exists "Public can view active listings" on public.listings;
create policy "Public can view active listings" on public.listings
for select to anon,authenticated
using (
 status='active'
 or seller_id=(select auth.uid())
 or public.is_app_admin()
 or exists(
  select 1 from public.conversations c
  where c.listing_id=id and (select auth.uid()) in(c.buyer_id,c.seller_id)
 )
);

-- Basic abuse control: cap each member at 20 messages per rolling minute.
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
 perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
 if (select count(*) from public.messages where sender_id=actor and created_at>now()-interval '1 minute')>=20 then
  raise exception 'You are sending messages too quickly. Please wait a moment.';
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
