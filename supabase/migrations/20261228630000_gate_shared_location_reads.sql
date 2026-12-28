-- Enforce the KSh 50 conversation unlock at the database boundary for shared locations.
-- UI visibility alone is not an access-control boundary.

drop policy if exists "Conversation participants read shared pins" on public.conversation_location_pins;
create policy "Conversation participants read shared pins" on public.conversation_location_pins
for select to authenticated using (
  exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and auth.uid() in (c.buyer_id, c.seller_id)
      and (
        not exists (
          select 1 from public.listings l
          where l.id = c.listing_id and l.listing_type in ('sale', 'exchange')
        )
        or exists (
          select 1 from public.connection_fee_payments p
          where p.conversation_id = c.id
            and p.buyer_id = c.buyer_id
            and p.status = 'paid'
        )
      )
  )
);

drop policy if exists "Conversation participants read live locations" on public.conversation_live_locations;
create policy "Conversation participants read live locations" on public.conversation_live_locations
for select to authenticated using (
  expires_at > now()
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id
      and auth.uid() in (c.buyer_id, c.seller_id)
      and (
        not exists (
          select 1 from public.listings l
          where l.id = c.listing_id and l.listing_type in ('sale', 'exchange')
        )
        or exists (
          select 1 from public.connection_fee_payments p
          where p.conversation_id = c.id
            and p.buyer_id = c.buyer_id
            and p.status = 'paid'
        )
      )
  )
);
