-- Supabase Storage objects must be deleted through the Storage API, not SQL.
-- Allow either member of a conversation to remove all of its private images
-- before the conversation record is permanently deleted.
drop policy if exists "Owners delete their conversation images" on storage.objects;
create policy "Conversation members delete their images"
on storage.objects for delete to authenticated
using(
 bucket_id='conversation-images'
 and (storage.foldername(name))[1] in(
  select c.id::text from public.conversations c
  where auth.uid() in(c.buyer_id,c.seller_id)
 )
);

-- Storage cleanup is performed by the authenticated client using
-- storage.from('conversation-images').remove(...). These RPCs only delete
-- application rows and never write directly to storage.objects.
create or replace function public.delete_conversation_permanently(p_conversation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in is required.'; end if;
 if not exists(
  select 1 from public.conversations c where c.id=p_conversation_id
   and auth.uid() in(c.buyer_id,c.seller_id)
 ) then raise exception 'Conversation not found.'; end if;
 delete from public.notifications
 where entity_type='conversation' and entity_id=p_conversation_id;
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
 delete from public.notifications where entity_type='conversation' and entity_id in(
  select c.id from public.conversations c where auth.uid() in(c.buyer_id,c.seller_id)
 );
 delete from public.conversations c where auth.uid() in(c.buyer_id,c.seller_id);
 get diagnostics removed=row_count;
 return removed;
end;
$$;
revoke all on function public.delete_all_conversations() from public,anon;
grant execute on function public.delete_all_conversations() to authenticated;
