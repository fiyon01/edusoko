-- Permanently remove a conversation and its messages for both participants.
-- Message rows cascade from conversations; remove stored images explicitly.
create or replace function public.delete_conversation_permanently(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path=''
as $$
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;
 if not exists (
  select 1 from public.conversations c
  where c.id=p_conversation_id and auth.uid() in(c.buyer_id,c.seller_id)
 ) then raise exception 'Conversation not found.'; end if;

 delete from storage.objects
 where bucket_id='conversation-images'
   and (storage.foldername(name))[1]=p_conversation_id::text;

 delete from public.conversations where id=p_conversation_id;
end;
$$;
revoke all on function public.delete_conversation_permanently(uuid) from public,anon;
grant execute on function public.delete_conversation_permanently(uuid) to authenticated;

create or replace function public.delete_all_conversations()
returns integer
language plpgsql
security definer
set search_path=''
as $$
declare removed integer;
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;

 delete from storage.objects
 where bucket_id='conversation-images'
   and (storage.foldername(name))[1] in (
    select c.id::text from public.conversations c
    where auth.uid() in(c.buyer_id,c.seller_id)
   );

 delete from public.conversations c
 where auth.uid() in(c.buyer_id,c.seller_id);
 get diagnostics removed=row_count;
 return removed;
end;
$$;
revoke all on function public.delete_all_conversations() from public,anon;
grant execute on function public.delete_all_conversations() to authenticated;
