-- EduSoko rider access, invitations, management and assigned package workflow.
-- Rider registration is invitation-only. No identity-document collection.

-- Extend the existing account type without changing buyer/seller behaviour.
alter table public.profiles drop constraint if exists profiles_account_type_check;
alter table public.profiles
  add constraint profiles_account_type_check
  check (account_type in ('buyer','seller','rider'));

create table if not exists public.rider_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  expires_at timestamptz not null default (now() + interval '7 days'),
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.rider_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null,
  phone text not null,
  vehicle_type text not null check (vehicle_type in ('motorcycle','bicycle','car','van','other')),
  vehicle_registration text not null default '',
  service_area text not null default 'Nairobi',
  status text not null default 'pending' check (status in ('pending','active','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.rider_invites enable row level security;
alter table public.rider_profiles enable row level security;
revoke all on public.rider_invites from anon, authenticated;
revoke all on public.rider_profiles from anon, authenticated;
grant select on public.rider_profiles to authenticated;
drop policy if exists "Admins read rider invitations" on public.rider_invites;
create policy "Admins read rider invitations" on public.rider_invites
for select to authenticated using (public.is_app_admin());
drop policy if exists "Riders and admins read rider profiles" on public.rider_profiles;
create policy "Riders and admins read rider profiles" on public.rider_profiles
for select to authenticated using (user_id = (select auth.uid()) or public.is_app_admin());

-- Admin creates a single-use code. The plaintext is returned only once.
create or replace function public.admin_create_rider_invite()
returns text language plpgsql security definer set search_path = '' as $$
declare code text;
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  code := 'ESR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20));
  insert into public.rider_invites(code_hash, created_by)
  values (md5(code), auth.uid());
  return code;
end;
$$;
revoke all on function public.admin_create_rider_invite() from public, anon;
grant execute on function public.admin_create_rider_invite() to authenticated;

-- Admin activates or suspends an already registered rider.
create or replace function public.admin_set_rider_status(
  p_rider_user_id uuid,
  p_status text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_status not in ('active','suspended') then
    raise exception 'Choose a valid rider status.';
  end if;
  update public.rider_profiles
  set status = p_status, updated_at = now()
  where user_id = p_rider_user_id;
  if not found then raise exception 'Rider account not found.'; end if;
end;
$$;
revoke all on function public.admin_set_rider_status(uuid,text) from public, anon;
grant execute on function public.admin_set_rider_status(uuid,text) to authenticated;

-- The existing auth trigger now enforces an invite code for the rider account type.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  requested_type text;
  invite_id uuid;
  rider_name text;
  rider_phone text;
  rider_vehicle text;
begin
  requested_type := coalesce(new.raw_user_meta_data ->> 'account_type', 'buyer');

  if requested_type = 'rider' then
    if length(coalesce(new.raw_user_meta_data ->> 'rider_invite_code','')) < 10 then
      raise exception 'A valid administrator invitation code is required to register as a rider.';
    end if;

    select id into invite_id
    from public.rider_invites
    where code_hash = md5(upper(trim(new.raw_user_meta_data ->> 'rider_invite_code')))
      and used_at is null
      and expires_at > now()
    for update;

    if invite_id is null then
      raise exception 'This rider invitation code is invalid, expired or already used.';
    end if;

    rider_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), '');
    rider_phone := coalesce(nullif(trim(new.raw_user_meta_data ->> 'rider_phone'), ''), '');
    rider_vehicle := coalesce(nullif(trim(new.raw_user_meta_data ->> 'vehicle_type'), ''), '');

    if char_length(rider_name) < 2 or char_length(rider_name) > 100 then
      raise exception 'Enter your full name.';
    end if;
    if char_length(rider_phone) < 7 or char_length(rider_phone) > 24 then
      raise exception 'Enter a valid phone number.';
    end if;
    if rider_vehicle not in ('motorcycle','bicycle','car','van','other') then
      raise exception 'Choose a valid vehicle type.';
    end if;

    update public.rider_invites
    set used_at = now(), used_by = new.id
    where id = invite_id;

    insert into public.profiles (id, full_name, account_type)
    values (new.id, rider_name, 'rider')
    on conflict (id) do update set
      full_name = excluded.full_name,
      account_type = 'rider';

    insert into public.rider_profiles (
      user_id, full_name, email, phone, vehicle_type,
      vehicle_registration, service_area, status
    )
    values (
      new.id,
      rider_name,
      lower(new.email),
      rider_phone,
      rider_vehicle,
      left(coalesce(trim(new.raw_user_meta_data ->> 'vehicle_registration'), ''), 30),
      left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'service_area'), ''), 'Nairobi'), 100),
      'pending'
    );

    return new;
  end if;

  insert into public.profiles (id, full_name, account_type)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    case when requested_type = 'seller' then 'seller' else 'buyer' end
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- Attach rider identity to delivery requests; this is the only assignment key.
alter table public.delivery_requests
  add column if not exists rider_user_id uuid references public.rider_profiles(user_id) on delete set null;

create index if not exists delivery_requests_rider_status_idx
  on public.delivery_requests(rider_user_id, status, created_at desc);

-- Allow assigned riders to read only their own delivery and its route.
drop policy if exists "Delivery participants and admins can read requests" on public.delivery_requests;
drop policy if exists "Delivery participants and admins read requests" on public.delivery_requests;
create policy "Delivery participants admins and assigned riders read requests"
on public.delivery_requests for select to authenticated
using (
  auth.uid() in (buyer_id, seller_id)
  or public.is_app_admin()
  or rider_user_id = (select auth.uid())
);

drop policy if exists "Delivery participants and admins can read locations" on public.delivery_locations;
drop policy if exists "Delivery participants and admins read locations" on public.delivery_locations;
create policy "Delivery participants admins and assigned riders read locations"
on public.delivery_locations for select to authenticated
using (
  exists (
    select 1 from public.delivery_requests d
    where d.id = delivery_request_id
      and (
        auth.uid() in (d.buyer_id, d.seller_id)
        or public.is_app_admin()
        or d.rider_user_id = (select auth.uid())
      )
  )
);

drop policy if exists "Delivery participants and admins read tracking events" on public.delivery_tracking_events;
create policy "Delivery participants admins and assigned riders read tracking events"
on public.delivery_tracking_events for select to authenticated
using (
  exists (
    select 1 from public.delivery_requests d
    where d.id = delivery_request_id
      and (
        auth.uid() in (d.buyer_id, d.seller_id)
        or public.is_app_admin()
        or d.rider_user_id = (select auth.uid())
      )
  )
);

-- Admin assigns a registered, active rider. Rider details are copied for a stable audit trail.
create or replace function public.admin_assign_delivery_to_rider(
  p_delivery_request_id uuid,
  p_rider_user_id uuid,
  p_note text default ''
)
returns text language plpgsql security definer set search_path = '' as $$
declare
  d public.delivery_requests%rowtype;
  r public.rider_profiles%rowtype;
  code text;
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if char_length(coalesce(p_note,'')) > 500 then
    raise exception 'Update note must be 500 characters or fewer.';
  end if;

  select * into d from public.delivery_requests
  where id = p_delivery_request_id for update;
  if not found then raise exception 'Delivery request not found.'; end if;
  if d.status not in ('ready_for_assignment','rider_assigned') then
    raise exception 'Both parties must accept the delivery quote before rider assignment.';
  end if;

  select * into r from public.rider_profiles
  where user_id = p_rider_user_id and status = 'active';
  if not found then raise exception 'Choose an active registered rider.'; end if;

  code := coalesce(
    d.tracking_code,
    'ES-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
  );

  update public.delivery_requests
  set
    status = 'rider_assigned',
    rider_user_id = r.user_id,
    rider_name = r.full_name,
    rider_phone = r.phone,
    rider_vehicle = concat_ws(' · ', r.vehicle_type, nullif(r.vehicle_registration,'')),
    tracking_code = code,
    rider_assigned_at = coalesce(rider_assigned_at, now()),
    delivery_issue_note = null
  where id = d.id;

  insert into public.delivery_tracking_events(delivery_request_id,status,note,created_by)
  values(d.id,'rider_assigned',trim(coalesce(p_note,'')),auth.uid());

  perform public.create_notification(
    d.buyer_id,'system','Rider assigned',
    'An approved EduSoko rider has been assigned to your package. Tracking code: ' || code,
    '/account/deliveries','delivery_request',d.id,auth.uid()
  );
  perform public.create_notification(
    d.seller_id,'system','Rider assigned',
    'An approved EduSoko rider has been assigned to this delivery.',
    '/account/deliveries','delivery_request',d.id,auth.uid()
  );
  perform public.create_notification(
    r.user_id,'system','New delivery assigned',
    'You have been assigned a package delivery. Open your rider dashboard for the route and instructions.',
    '/rider/dashboard','delivery_request',d.id,auth.uid()
  );

  return code;
end;
$$;
revoke all on function public.admin_assign_delivery_to_rider(uuid,uuid,text) from public, anon;
grant execute on function public.admin_assign_delivery_to_rider(uuid,uuid,text) to authenticated;

-- Rider can progress only a delivery explicitly assigned to their own active account.
create or replace function public.rider_update_delivery_status(
  p_delivery_request_id uuid,
  p_status text,
  p_note text default ''
)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype;
begin
  if auth.uid() is null or not exists (
    select 1 from public.rider_profiles r
    where r.user_id = auth.uid() and r.status = 'active'
  ) then
    raise exception 'An active rider account is required.';
  end if;
  if p_status not in ('picked_up','in_transit','delivered','issue') then
    raise exception 'Choose a valid delivery update.';
  end if;
  if char_length(coalesce(p_note,'')) > 500 then
    raise exception 'Update note must be 500 characters or fewer.';
  end if;

  select * into d from public.delivery_requests
  where id = p_delivery_request_id and rider_user_id = auth.uid()
  for update;
  if not found then raise exception 'This delivery is not assigned to your account.'; end if;

  if p_status = 'picked_up' then
    if d.status <> 'rider_assigned' then raise exception 'This package is not awaiting collection.'; end if;
    update public.delivery_requests
    set status='picked_up', package_collected_at=coalesce(package_collected_at,now())
    where id=d.id;
  elsif p_status = 'in_transit' then
    if d.status <> 'picked_up' then raise exception 'Confirm collection before marking the package in transit.'; end if;
    update public.delivery_requests set status='in_transit' where id=d.id;
  elsif p_status = 'delivered' then
    if d.status <> 'in_transit' then raise exception 'The package must be in transit before marking it delivered.'; end if;
    update public.delivery_requests
    set status='delivered', package_delivered_at=coalesce(package_delivered_at,now())
    where id=d.id;
  elsif p_status = 'issue' then
    if d.status not in ('rider_assigned','picked_up','in_transit') then
      raise exception 'An issue can only be reported for an active delivery.';
    end if;
    update public.delivery_requests
    set status='issue', delivery_issue_note=trim(coalesce(p_note,''))
    where id=d.id;
  end if;

  insert into public.delivery_tracking_events(delivery_request_id,status,note,created_by)
  values(d.id,p_status,trim(coalesce(p_note,'')),auth.uid());

  perform public.create_notification(
    d.buyer_id,'system','Package update',
    case p_status
      when 'picked_up' then 'The rider collected your package.'
      when 'in_transit' then 'Your package is on its way to the delivery destination.'
      when 'delivered' then 'The rider marked your package as delivered. Please confirm receipt in EduSoko.'
      else 'The rider reported an issue with your delivery. EduSoko operations will follow up.'
    end,
    '/account/deliveries','delivery_request',d.id,auth.uid()
  );
  perform public.create_notification(
    d.seller_id,'system','Delivery update',
    'Your delivery status is now ' || replace(p_status,'_',' ') || '.',
    '/account/deliveries','delivery_request',d.id,auth.uid()
  );
end;
$$;
revoke all on function public.rider_update_delivery_status(uuid,text,text) from public, anon;
grant execute on function public.rider_update_delivery_status(uuid,text,text) to authenticated;

comment on table public.rider_profiles is
'Approved EduSoko delivery rider accounts. Registration requires a single-use administrator invitation code.';
comment on table public.rider_invites is
'Single-use, expiring rider invitation hashes. Plaintext invitation codes are returned only once to administrators.';
