-- Send a fixed pickup pin as a real conversation message in the same transaction.
create or replace function public.share_conversation_location_pin_and_message(
  p_conversation_id uuid,
  p_label text,
  p_landmark text,
  p_latitude double precision,
  p_longitude double precision,
  p_client_message_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  conv public.conversations%rowtype;
  pin_id uuid;
  message_id uuid;
  map_url text;
  message_body text;
begin
  if actor is null then raise exception 'Sign in to share a pickup location.'; end if;
  select * into conv from public.conversations where id = p_conversation_id for update;
  if not found or actor not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;
  if not public.conversation_connection_unlocked(conv.id) then
    raise exception 'Both members must unlock this connection before sharing a pickup location.';
  end if;
  if p_client_message_id is null then raise exception 'Message reference is required.'; end if;
  select id into message_id from public.messages
    where sender_id = actor and client_message_id = p_client_message_id;
  if message_id is not null then return message_id; end if;
  if char_length(trim(coalesce(p_label, ''))) not between 3 and 120 then
    raise exception 'Enter a location name between 3 and 120 characters.';
  end if;
  if char_length(coalesce(p_landmark, '')) > 240 then
    raise exception 'Landmark must be 240 characters or fewer.';
  end if;
  if p_latitude is null or p_longitude is null
     or p_latitude not between -5.5 and 5.5
     or p_longitude not between 33 and 42.5 then
    raise exception 'Enter valid Kenya map coordinates.';
  end if;

  insert into public.conversation_location_pins(
    conversation_id, label, landmark, latitude, longitude, created_by
  ) values (
    conv.id, trim(p_label), trim(coalesce(p_landmark, '')),
    p_latitude, p_longitude, actor
  ) returning id into pin_id;

  map_url := 'https://www.openstreetmap.org/?mlat=' || p_latitude::text ||
    '&mlon=' || p_longitude::text || '#map=17/' ||
    p_latitude::text || '/' || p_longitude::text;
  message_body := '📍 Pickup location: ' || trim(p_label);
  if char_length(trim(coalesce(p_landmark, ''))) > 0 then
    message_body := message_body || E'\nLandmark: ' || trim(p_landmark);
  end if;
  message_body := message_body || E'\nOpen directions: ' || map_url;

  insert into public.messages(conversation_id, sender_id, client_message_id, body)
  values (conv.id, actor, p_client_message_id, message_body)
  returning id into message_id;

  update public.conversations set
    last_message_preview = left(message_body, 160),
    last_message_at = now(),
    updated_at = now(),
    buyer_last_read_at = case when actor = conv.buyer_id then now() else buyer_last_read_at end,
    seller_last_read_at = case when actor = conv.seller_id then now() else seller_last_read_at end
  where id = conv.id;

  return message_id;
end;
$$;
revoke all on function public.share_conversation_location_pin_and_message(uuid,text,text,double precision,double precision,uuid) from public, anon;
grant execute on function public.share_conversation_location_pin_and_message(uuid,text,text,double precision,double precision,uuid) to authenticated;
comment on function public.share_conversation_location_pin_and_message(uuid,text,text,double precision,double precision,uuid)
is 'Atomically saves a fixed pickup pin and sends its map link as a message to both conversation participants.';
