-- Enforce giveaway reservation and completion rules in the database, not only in UI.
create or replace function public.guard_listing_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) = old.seller_id and not public.is_app_admin() then
    if new.seller_id <> old.seller_id then
      raise exception 'Listing ownership cannot be changed.';
    end if;
    if new.listing_type is distinct from old.listing_type and (
      old.status = 'reserved'
      or exists (select 1 from public.giveaway_requests gr where gr.listing_id = old.id)
    ) then
      raise exception 'The listing type cannot change after requests or reservations exist.';
    end if;
    if new.status is distinct from old.status and not (
      (old.status = 'active' and new.status in ('reserved','sold','given_away','unavailable','removed'))
      or (old.status = 'reserved' and new.status in ('active','sold','given_away'))
      or (old.status = 'unavailable' and new.status in ('active','removed'))
    ) then
      raise exception 'That listing status change is not allowed.';
    end if;
  end if;

  if new.listing_type = 'giveaway' and new.status = 'sold' then
    raise exception 'A giveaway cannot be marked as sold.';
  end if;
  if new.listing_type = 'giveaway' and new.status = 'reserved'
     and not exists (
       select 1 from public.giveaway_requests gr
       where gr.listing_id = old.id and gr.status = 'selected'
     ) then
    raise exception 'A giveaway can only be reserved after a recipient is selected.';
  end if;
  if new.listing_type = 'giveaway' and new.status = 'given_away'
     and not exists (
       select 1 from public.giveaway_requests gr
       where gr.listing_id = old.id and gr.status = 'completed'
     ) then
    raise exception 'Both giver and recipient must confirm handover before completion.';
  end if;
  return new;
end;
$$;

-- Mark the recipient selected before reserving the listing so the database
-- guard can verify that the reservation has a real request behind it.
create or replace function public.select_giveaway_recipient(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare req public.giveaway_requests%rowtype; item public.listings%rowtype; target_listing_id uuid;
begin
  -- Lock the listing first for every competing selection to avoid deadlocks
  -- between two request rows competing for the same single-item giveaway.
  select listing_id into target_listing_id from public.giveaway_requests where id = p_request_id;
  if target_listing_id is null then raise exception 'Giveaway request not found.'; end if;
  select * into item from public.listings where id = target_listing_id for update;
  if not found then raise exception 'Giveaway item not found.'; end if;
  select * into req from public.giveaway_requests where id = p_request_id for update;
  if not found then raise exception 'Giveaway request not found.'; end if;
  if item.seller_id <> (select auth.uid()) then raise exception 'Only the giver can select a recipient.'; end if;
  if item.listing_type <> 'giveaway' or item.status <> 'active' or req.status <> 'pending' then
    raise exception 'This giveaway is no longer available for selection.';
  end if;
  update public.giveaway_requests set status = 'declined'
    where listing_id = item.id and status = 'pending' and id <> req.id;
  update public.giveaway_requests set status = 'selected' where id = req.id;
  update public.listings set status = 'reserved' where id = item.id;
end;
$$;
revoke all on function public.select_giveaway_recipient(uuid) from public, anon;
grant execute on function public.select_giveaway_recipient(uuid) to authenticated;

-- Do not allow a listing with an active giveaway request or reservation to
-- be deleted behind the other participant's back.
drop policy if exists "Sellers delete their own listings" on public.listings;
create policy "Sellers delete unreserved listings without active giveaway requests"
on public.listings for delete to authenticated
using (
  public.is_app_admin()
  or (
    seller_id = (select auth.uid())
    and status <> 'reserved'
    and not exists (
      select 1 from public.giveaway_requests gr
      where gr.listing_id = listings.id and gr.status in ('pending','selected')
    )
  )
);


-- Listing status notifications are reserved for administrator/moderation changes.
-- Seller actions and giveaway reservation events already have their own feedback.
create or replace function public.notify_listing_status_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and public.is_app_admin() then
    perform public.create_notification(new.seller_id,'listing_status_changed','Listing status updated',
      'Your listing "' || new.title || '" is now ' || replace(new.status,'_',' ') || '.',
      '/sell/listings','listing',new.id,(select auth.uid()));
  end if;
  return new;
end;
$$;


-- A person who requested a giveaway must be able to see its title/location
-- after it becomes reserved or completed, without creating recursive RLS checks.
create or replace function public.can_view_requested_giveaway(p_listing_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.giveaway_requests gr
    where gr.listing_id = p_listing_id and gr.requester_id = (select auth.uid())
  );
$$;
revoke all on function public.can_view_requested_giveaway(uuid) from public;
grant execute on function public.can_view_requested_giveaway(uuid) to anon, authenticated;

drop policy if exists "Public can view active listings" on public.listings;
create policy "Public can view active listings"
on public.listings for select to anon, authenticated
using (
  status = 'active'
  or seller_id = (select auth.uid())
  or public.is_app_admin()
  or public.can_view_requested_giveaway(id)
);


-- The public listing policy calls this safe boolean helper for anonymous reads.
-- It returns false when auth.uid() is null and exposes no admin membership data.
grant execute on function public.is_app_admin() to anon;
