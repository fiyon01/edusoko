-- Connection-fee eligibility must follow every product discussed in a shared
-- buyer/seller conversation, not only conversations.listing_id (the display
-- context can change when the buyer opens another product from the same seller).

create or replace function public.connection_fee_status(p_conversation_id uuid)
returns table(is_unlocked boolean,payment_status text,paid_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 conv public.conversations%rowtype;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 select * into conv from public.conversations where id=p_conversation_id;
 if not found or actor not in(conv.buyer_id,conv.seller_id) then
  raise exception 'Conversation not found.';
 end if;

 -- A thread requires the fee if at least one product discussed in it is a
 -- sale or exchange. Include the current display listing for legacy rows.
 if not exists(
  select 1
  from public.listings l
  where l.listing_type in ('sale','exchange')
    and (
      l.id=conv.listing_id
      or exists(
        select 1 from public.conversation_listings cl
        where cl.conversation_id=conv.id and cl.listing_id=l.id
      )
    )
 ) then
  return query select true,'not_required'::text,null::timestamptz;
  return;
 end if;

 if exists(
  select 1 from public.connection_fee_payments p
  where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id and p.status='paid'
 ) then
  return query
   select true,'paid'::text,
    (select p.paid_at from public.connection_fee_payments p
     where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id and p.status='paid'
     order by p.paid_at desc limit 1);
 else
  return query
   select false,
    coalesce(
     (select p.status from public.connection_fee_payments p
      where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id
      order by p.created_at desc limit 1),
     'unpaid'
    ),
    null::timestamptz;
 end if;
end;
$$;
revoke all on function public.connection_fee_status(uuid) from public,anon;
grant execute on function public.connection_fee_status(uuid) to authenticated;

-- Apply the same conversation-wide rule to message protection. Otherwise the
-- payment modal and the actual contact-sharing gate could disagree.
create or replace function public.guard_unpaid_contact_sharing()
returns trigger language plpgsql set search_path='' as $$
declare
 conv public.conversations%rowtype;
 requires_fee boolean;
begin
 select * into conv from public.conversations where id=new.conversation_id;
 if not found then return new; end if;

 select exists(
  select 1
  from public.listings l
  where l.listing_type in ('sale','exchange')
    and (
      l.id=conv.listing_id
      or exists(
        select 1 from public.conversation_listings cl
        where cl.conversation_id=conv.id and cl.listing_id=l.id
      )
    )
 ) into requires_fee;

 if requires_fee
   and not exists(
    select 1 from public.connection_fee_payments p
    where p.conversation_id=conv.id
      and p.buyer_id=conv.buyer_id
      and p.status='paid'
   )
   and (
     new.body ~* '(https?://|www[.])'
     or new.body ~* '(([+]254|254)(7|1)[0-9]{8}|0(7|1)[0-9]{8})'
     or new.body ~* '(whatsapp|wa[.]me|call me|text me|my number|pin location|share location|google maps|maps[.]app)'
     or new.body ~* '(-?[0-9]{1,2}[.][0-9]{4,}[,[:space:]]+-?[0-9]{1,3}[.][0-9]{4,})'
   ) then
  raise exception 'Unlock contact and location sharing with the KSh 50 connection fee before sharing phone numbers, links or map coordinates.';
 end if;
 return new;
end;
$$;

comment on function public.connection_fee_status(uuid) is
 'Returns the KSh 50 connection-fee state for the buyer/seller conversation, considering every linked sale or exchange listing.';
