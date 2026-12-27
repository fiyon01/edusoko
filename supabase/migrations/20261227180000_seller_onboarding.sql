-- EduSoko seller onboarding foundation.
-- Identity documents are intentionally not collected in this first workflow.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (char_length(full_name) <= 120),
  constraint profiles_phone_length check (phone is null or char_length(phone) <= 30)
);

create table if not exists public.seller_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  seller_type text not null check (seller_type in ('individual','parent_guardian','bookshop','school_supplier','registered_business')),
  public_location text not null,
  bio text not null default '',
  pickup_available boolean not null default true,
  delivery_available boolean not null default false,
  status text not null default 'draft' check (status in ('draft','pending_review','approved','rejected','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seller_display_name_length check (char_length(display_name) between 2 and 80),
  constraint seller_location_length check (char_length(public_location) between 2 and 100),
  constraint seller_bio_length check (char_length(bio) <= 500)
);

create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  verification_type text not null check (verification_type in ('phone','identity','business')),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  applicant_note text not null default '',
  reviewer_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint verification_note_length check (char_length(applicant_note) <= 500)
);

create index if not exists verification_requests_user_created_idx
  on public.verification_requests(user_id, submitted_at desc);

create unique index if not exists one_pending_verification_per_type
  on public.verification_requests(user_id, verification_type)
  where status = 'pending';

create table if not exists public.verification_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.verification_requests(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('submitted','approved','rejected','cancelled')),
  note text,
  created_at timestamptz not null default now()
);

create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_app_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_admins a
    where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_app_admin() from public;
grant execute on function public.is_app_admin() to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists seller_profiles_set_updated_at on public.seller_profiles;
create trigger seller_profiles_set_updated_at before update on public.seller_profiles
for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.seller_profiles enable row level security;
alter table public.verification_requests enable row level security;
alter table public.verification_events enable row level security;
alter table public.app_admins enable row level security;

drop policy if exists "Profiles are readable by owner" on public.profiles;
create policy "Profiles are readable by owner"
on public.profiles for select to authenticated
using ((select auth.uid()) = id or public.is_app_admin());

drop policy if exists "Profiles are insertable by owner" on public.profiles;
create policy "Profiles are insertable by owner"
on public.profiles for insert to authenticated
with check ((select auth.uid()) = id);

drop policy if exists "Profiles are editable by owner" on public.profiles;
create policy "Profiles are editable by owner"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Seller profiles are publicly readable when approved" on public.seller_profiles;
create policy "Seller profiles are publicly readable when approved"
on public.seller_profiles for select to anon, authenticated
using (status = 'approved' or (select auth.uid()) = user_id or public.is_app_admin());

drop policy if exists "Users create their seller profile" on public.seller_profiles;
create policy "Users create their seller profile"
on public.seller_profiles for insert to authenticated
with check ((select auth.uid()) = user_id and status in ('draft','pending_review'));

create or replace function public.prevent_seller_status_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $seller_guard$
begin
  if (select auth.uid()) = old.user_id
     and not public.is_app_admin()
     and new.status is distinct from old.status
     and not (old.status = 'rejected' and new.status = 'pending_review') then
    raise exception 'Seller status can only be changed by an authorised reviewer.';
  end if;
  return new;
end;
$seller_guard$;

drop trigger if exists seller_status_guard on public.seller_profiles;
create trigger seller_status_guard
before update on public.seller_profiles
for each row execute function public.prevent_seller_status_escalation();

drop policy if exists "Users update their seller profile" on public.seller_profiles;
create policy "Users update their seller profile"
on public.seller_profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists "Admins manage seller profiles" on public.seller_profiles;
create policy "Admins manage seller profiles"
on public.seller_profiles for update to authenticated
using (public.is_app_admin())
with check (public.is_app_admin());

drop policy if exists "Owners read their verification requests" on public.verification_requests;
create policy "Owners read their verification requests"
on public.verification_requests for select to authenticated
using ((select auth.uid()) = user_id or public.is_app_admin());

drop policy if exists "Owners submit verification requests" on public.verification_requests;
create policy "Owners submit verification requests"
on public.verification_requests for insert to authenticated
with check ((select auth.uid()) = user_id and status = 'pending' and reviewed_by is null and reviewed_at is null);

drop policy if exists "Admins review verification requests" on public.verification_requests;
create policy "Admins review verification requests"
on public.verification_requests for update to authenticated
using (public.is_app_admin())
with check (public.is_app_admin());

drop policy if exists "Verification events visible to owner or admin" on public.verification_events;
create policy "Verification events visible to owner or admin"
on public.verification_events for select to authenticated
using (
  public.is_app_admin() or exists (
    select 1 from public.verification_requests r
    where r.id = request_id and r.user_id = (select auth.uid())
  )
);

drop policy if exists "Admins record verification events" on public.verification_events;
create policy "Admins record verification events"
on public.verification_events for insert to authenticated
with check (public.is_app_admin() and actor_id = (select auth.uid()));

drop policy if exists "Admins can read admin membership" on public.app_admins;
create policy "Admins can read admin membership"
on public.app_admins for select to authenticated
using (user_id = (select auth.uid()) or public.is_app_admin());

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.seller_profiles to authenticated;
grant select, insert on public.verification_requests to authenticated;
grant update on public.verification_requests to authenticated;
grant select, insert on public.verification_events to authenticated;
grant select on public.seller_profiles to anon;

create or replace function public.log_verification_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $verification_log$
begin
  insert into public.verification_events (request_id, actor_id, event_type, note)
  values (new.id, new.user_id, 'submitted', 'Verification request submitted.');
  return new;
end;
$verification_log$;

drop trigger if exists verification_request_submitted on public.verification_requests;
create trigger verification_request_submitted
after insert on public.verification_requests
for each row execute function public.log_verification_submission();

comment on table public.verification_requests is
'Private seller verification workflow. Do not store identity document numbers or files here.';
comment on table public.seller_profiles is
'Public seller-facing profile fields only. Keep private contact and identity data in profiles or restricted systems.';
