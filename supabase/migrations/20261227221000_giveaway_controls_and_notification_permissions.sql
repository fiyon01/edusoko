-- Tighten notification writes and add giver-controlled request decline.
revoke update on public.notifications from authenticated;
grant update(read_at) on public.notifications to authenticated;

create or replace function public.decline_giveaway_request(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare req public.giveaway_requests%rowtype; owner_id uuid;
begin
  select * into req from public.giveaway_requests where id = p_request_id for update;
  if not found or req.status <> 'pending' then raise exception 'This request is no longer pending.'; end if;
  select seller_id into owner_id from public.listings where id = req.listing_id;
  if owner_id <> (select auth.uid()) then raise exception 'Only the giver can decline this request.'; end if;
  update public.giveaway_requests set status = 'declined' where id = req.id;
end;
$$;
revoke all on function public.decline_giveaway_request(uuid) from public, anon;
grant execute on function public.decline_giveaway_request(uuid) to authenticated;
