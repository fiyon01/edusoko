-- Allow a requester to try again after a declined/cancelled request, while
-- preventing duplicate active requests for the same giveaway.
alter table public.giveaway_requests
  drop constraint if exists giveaway_requests_listing_id_requester_id_key;
create unique index if not exists giveaway_requests_one_active_per_person_idx
  on public.giveaway_requests(listing_id, requester_id)
  where status in ('pending','selected');

-- A selected reservation can be released by either participant if collection
-- cannot happen. The listing returns to active; no timeout silently completes it.
create or replace function public.cancel_selected_giveaway_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare req public.giveaway_requests%rowtype; item public.listings%rowtype;
begin
  select * into req from public.giveaway_requests where id = p_request_id for update;
  if not found or req.status <> 'selected' then raise exception 'This giveaway reservation is no longer active.'; end if;
  select * into item from public.listings where id = req.listing_id for update;
  if (select auth.uid()) <> item.seller_id and (select auth.uid()) <> req.requester_id then
    raise exception 'Only the giver or selected recipient can release this reservation.';
  end if;
  if item.status <> 'reserved' then raise exception 'The giveaway is no longer reserved.'; end if;
  update public.listings set status = 'active' where id = item.id;
  update public.giveaway_requests set status = 'cancelled' where id = req.id;
end;
$$;
revoke all on function public.cancel_selected_giveaway_request(uuid) from public, anon;
grant execute on function public.cancel_selected_giveaway_request(uuid) to authenticated;

-- Notify the other participant when either side releases a selected giveaway.
create or replace function public.notify_giveaway_request_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare owner_id uuid; item_title text; recipient_id uuid; actor_id uuid;
begin
  select seller_id, title into owner_id, item_title from public.listings where id = new.listing_id;
  actor_id := auth.uid();
  if tg_op = 'INSERT' then
    perform public.create_notification(owner_id,'giveaway_request_received','New giveaway request',
      'Someone has requested your free item: ' || item_title,
      '/sell/giveaways','giveaway_request',new.id,new.requester_id);
  elsif new.status is distinct from old.status then
    if new.status = 'selected' then
      perform public.create_notification(new.requester_id,'giveaway_request_selected','You were selected',
        'The giver selected you for: ' || item_title,
        '/account/giveaways','giveaway_request',new.id,owner_id);
    elsif new.status = 'declined' then
      perform public.create_notification(new.requester_id,'giveaway_request_declined','Giveaway update',
        'Your request for ' || item_title || ' was not selected.',
        '/account/giveaways','giveaway_request',new.id,owner_id);
    elsif new.status = 'cancelled' then
      recipient_id := case when actor_id = owner_id then new.requester_id else owner_id end;
      perform public.create_notification(recipient_id,'giveaway_reservation_cancelled','Giveaway reservation released',
        'The reservation for ' || item_title || ' was cancelled. The item may become available again.',
        case when recipient_id = owner_id then '/sell/giveaways' else '/account/giveaways' end,
        'giveaway_request',new.id,actor_id);
    elsif new.status = 'completed' then
      perform public.create_notification(owner_id,'giveaway_handover_confirmed','Giveaway completed',
        'The handover for ' || item_title || ' has been confirmed.',
        '/sell/giveaways','giveaway_request',new.id,new.requester_id);
      perform public.create_notification(new.requester_id,'giveaway_handover_confirmed','Giveaway completed',
        'The handover for ' || item_title || ' has been confirmed.',
        '/account/giveaways','giveaway_request',new.id,owner_id);
    end if;
  end if;
  return new;
end;
$$;
