-- EduSoko GeoMesh motorcycle route estimates.
-- Triangular cells are a deterministic spatial index; road distance comes only
-- from a motorcycle route over the OpenStreetMap road graph (Valhalla).

create table if not exists public.delivery_route_estimates (
  id uuid primary key default gen_random_uuid(),
  delivery_request_id uuid not null references public.delivery_requests(id) on delete cascade,
  provider text not null,
  costing_model text not null check (costing_model in ('motorcycle')),
  straight_line_distance_km numeric(8,3) not null check (straight_line_distance_km > 0),
  road_distance_km numeric(8,2) not null check (road_distance_km > 0),
  detour_ratio numeric(8,3) not null check (detour_ratio > 0),
  confidence text not null check (confidence in ('high','medium','low')),
  confidence_reasons jsonb not null default '[]'::jsonb,
  maximum_snap_distance_metres numeric(10,2),
  pickup_mesh_cell text not null,
  dropoff_mesh_cell text not null,
  route_shape text,
  requested_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

create index if not exists delivery_route_estimates_request_created_idx
  on public.delivery_route_estimates(delivery_request_id, created_at desc);

alter table public.delivery_route_estimates enable row level security;
revoke all on public.delivery_route_estimates from anon, authenticated;
grant select, insert on public.delivery_route_estimates to authenticated;

drop policy if exists "Admins can read delivery route estimates" on public.delivery_route_estimates;
create policy "Admins can read delivery route estimates"
on public.delivery_route_estimates for select to authenticated
using (public.is_app_admin());

drop policy if exists "Admins can create delivery route estimates" on public.delivery_route_estimates;
create policy "Admins can create delivery route estimates"
on public.delivery_route_estimates for insert to authenticated
with check (public.is_app_admin() and requested_by = auth.uid());

alter table public.delivery_requests
  add column if not exists route_estimate_id uuid
  references public.delivery_route_estimates(id) on delete set null;

-- Replace the four-argument function with a compatible five-argument version.
-- The fifth argument is optional so existing manual-distance workflows remain
-- available when GPS routing is unavailable and the admin verifies the road km.
drop function if exists public.admin_quote_delivery_calculated(uuid,numeric,integer,text);

create or replace function public.admin_quote_delivery_calculated(
  p_delivery_request_id uuid,
  p_road_distance_km numeric,
  p_adjustment_kes integer default 0,
  p_quote_note text default '',
  p_route_estimate_id uuid default null
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  d public.delivery_requests%rowtype;
  t public.marketplace_transactions%rowtype;
  pricing public.delivery_pricing_settings%rowtype;
  route_estimate public.delivery_route_estimates%rowtype;
  distance_km numeric(8,2);
  distance_fee integer;
  final_fee integer;
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_road_distance_km is null or p_road_distance_km <= 0 or p_road_distance_km > 500 then
    raise exception 'Enter a valid verified road distance in kilometres.';
  end if;
  distance_km := round(p_road_distance_km,2);
  if distance_km <= 0 then raise exception 'Road distance must be at least 0.01 km.'; end if;
  if p_adjustment_kes is null or p_adjustment_kes < -100000 or p_adjustment_kes > 100000 then
    raise exception 'Enter a valid adjustment amount.';
  end if;
  if char_length(coalesce(p_quote_note,'')) > 500 then
    raise exception 'Quote note must be 500 characters or fewer.';
  end if;
  if p_adjustment_kes <> 0 and char_length(trim(coalesce(p_quote_note,''))) < 5 then
    raise exception 'Explain any positive or negative quote adjustment in the note.';
  end if;

  if p_route_estimate_id is not null then
    select * into route_estimate
    from public.delivery_route_estimates
    where id = p_route_estimate_id
      and delivery_request_id = p_delivery_request_id
    for share;
    if not found then raise exception 'The selected route estimate does not belong to this delivery.'; end if;
    if abs(route_estimate.road_distance_km - distance_km) > 0.01 then
      raise exception 'The quoted road distance no longer matches the selected route estimate. Recalculate the route.';
    end if;
    if route_estimate.confidence = 'low' and char_length(trim(coalesce(p_quote_note,''))) < 10 then
      raise exception 'Low-confidence route: add a note confirming the manual route verification.';
    end if;
  end if;

  select * into pricing from public.delivery_pricing_settings where singleton;
  if not found or (pricing.base_fee_kes=0 and pricing.rate_per_km_kes=0 and pricing.minimum_fare_kes=0) then
    raise exception 'Configure the delivery pricing tariff before issuing quotes.';
  end if;
  select * into d from public.delivery_requests where id=p_delivery_request_id for update;
  if not found or d.status not in ('awaiting_quote','quote_offered') then
    raise exception 'This delivery is not ready for a quote.';
  end if;
  if not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='pickup')
     or not exists(select 1 from public.delivery_locations l where l.delivery_request_id=d.id and l.location_type='dropoff') then
    raise exception 'Both pickup and delivery locations are required before quoting.';
  end if;

  distance_fee := ceil(distance_km * pricing.rate_per_km_kes)::integer;
  final_fee := greatest(pricing.minimum_fare_kes, pricing.base_fee_kes + distance_fee + p_adjustment_kes);
  if final_fee < 1 or final_fee > 100000 then
    raise exception 'Calculated delivery fee is outside the permitted range.';
  end if;

  update public.delivery_requests set
    status='quote_offered',
    quote_kes=final_fee,
    quote_payer='buyer',
    quote_note=trim(coalesce(p_quote_note,'')),
    quoted_by=auth.uid(),
    quoted_at=now(),
    buyer_quote_accepted_at=null,
    seller_quote_accepted_at=null,
    seller_package_ready_at=null,
    seller_package_ready_by=null,
    seller_package_ready_note='',
    delivery_payment_status='unpaid',
    delivery_payment_reference=null,
    delivery_payment_paid_at=null,
    route_distance_km=distance_km,
    route_estimate_id=p_route_estimate_id,
    quote_base_fee_kes=pricing.base_fee_kes,
    quote_distance_fee_kes=distance_fee,
    quote_adjustment_kes=p_adjustment_kes,
    quote_minimum_fare_kes=pricing.minimum_fare_kes,
    quote_pricing_version=pricing.version
  where id=d.id;

  select * into t from public.marketplace_transactions where id=d.transaction_id;
  perform public.create_notification(d.buyer_id,'system','Your delivery quote is ready',
    'EduSoko has prepared a delivery quote of KSh '||final_fee::text||'. Review it in this transaction and accept or decline. Only you decide whether to proceed.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Delivery quote sent to buyer',
    'EduSoko has sent the delivery quote to the buyer. You do not need to accept or pay the quote. Continue your existing sale arrangement with the buyer.',
    '/account/transactions/'||t.id::text,'delivery_request',d.id,auth.uid());
  return final_fee;
end;
$$;

revoke all on function public.admin_quote_delivery_calculated(uuid,numeric,integer,text,uuid) from public,anon;
grant execute on function public.admin_quote_delivery_calculated(uuid,numeric,integer,text,uuid) to authenticated;

comment on table public.delivery_route_estimates is
  'Auditable motorcycle road-route estimates. GeoMesh triangle IDs are spatial indexes only; road kilometres are supplied by the configured routing graph.';
