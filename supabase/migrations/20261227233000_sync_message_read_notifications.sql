-- Clear message alerts when a participant opens the matching conversation.
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 update public.conversations set
  buyer_last_read_at=case when buyer_id=actor then now() else buyer_last_read_at end,
  seller_last_read_at=case when seller_id=actor then now() else seller_last_read_at end
 where id=p_conversation_id and (buyer_id=actor or seller_id=actor);
 if not found then raise exception 'Conversation not found.'; end if;
 update public.notifications set read_at=coalesce(read_at,now())
 where user_id=actor and type='message_received' and entity_type='conversation'
 and entity_id=p_conversation_id and read_at is null;
end; $$;
revoke all on function public.mark_conversation_read(uuid) from public,anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
