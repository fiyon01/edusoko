-- Admin review controls for encrypted seller identity submissions.
drop policy if exists "Admins update seller identity records" on public.seller_identity_records;
create policy "Admins update seller identity records"
on public.seller_identity_records for update to authenticated
using (public.is_app_admin())
with check (public.is_app_admin());

create or replace function public.review_seller_identity(
  p_user_id uuid,
  p_status text,
  p_reviewer_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'Invalid review decision.';
  end if;
  if char_length(trim(coalesce(p_reviewer_note,''))) < 5 then
    raise exception 'A reviewer note is required.';
  end if;

  update public.seller_identity_records
  set status = p_status,
      reviewer_note = left(trim(p_reviewer_note),500),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'Seller identity record not found.';
  end if;

  insert into public.seller_identity_access_events (actor_id, subject_user_id, action)
  values (auth.uid(), p_user_id, p_status);
end;
$$;

revoke all on function public.review_seller_identity(uuid,text,text) from public;
grant execute on function public.review_seller_identity(uuid,text,text) to authenticated;

alter table public.seller_identity_records
  add column if not exists consented_at timestamptz not null default now();

create table if not exists public.seller_identity_access_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id) on delete restrict,
  subject_user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('viewed','approved','rejected')),
  created_at timestamptz not null default now()
);

alter table public.seller_identity_access_events enable row level security;
revoke all on public.seller_identity_access_events from anon, authenticated;
grant insert, select on public.seller_identity_access_events to authenticated;

drop policy if exists "Admins log identity access" on public.seller_identity_access_events;
create policy "Admins log identity access"
on public.seller_identity_access_events for insert to authenticated
with check (public.is_app_admin() and actor_id = (select auth.uid()));

drop policy if exists "Admins read identity access logs" on public.seller_identity_access_events;
create policy "Admins read identity access logs"
on public.seller_identity_access_events for select to authenticated
using (public.is_app_admin());

-- Refresh the recorded acknowledgement whenever a seller resubmits an ID.
create or replace function public.save_seller_identity(
  p_encrypted_id text,
  p_iv text,
  p_auth_tag text,
  p_last_four text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Sign in is required.';
  end if;
  if not exists (
    select 1 from public.seller_profiles s
    where s.user_id = current_user_id
  ) then
    raise exception 'Create your seller profile before submitting identity details.';
  end if;
  if length(p_encrypted_id) > 2048 or length(p_iv) > 64 or length(p_auth_tag) > 64
     or p_last_four !~ '^[0-9]{4}$' then
    raise exception 'Invalid identity verification details.';
  end if;

  insert into public.seller_identity_records
    (user_id, encrypted_id, iv, auth_tag, last_four, status, reviewer_note, reviewed_by, submitted_at, reviewed_at, consented_at)
  values
    (current_user_id, p_encrypted_id, p_iv, p_auth_tag, p_last_four, 'pending', null, null, now(), null, now())
  on conflict (user_id) do update set
    encrypted_id = excluded.encrypted_id,
    iv = excluded.iv,
    auth_tag = excluded.auth_tag,
    last_four = excluded.last_four,
    status = 'pending',
    reviewer_note = null,
    reviewed_by = null,
    submitted_at = now(),
    reviewed_at = null,
    consented_at = now();
end;
$$;

-- A seller profile cannot be approved until the seller's identity check is approved.
create or replace function public.require_verified_seller_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved'
     and not exists (
       select 1 from public.seller_identity_records r
       where r.user_id = new.user_id and r.status = 'approved'
     ) then
    raise exception 'Complete and approve seller identity verification before approving this seller profile.';
  end if;
  return new;
end;
$$;

drop trigger if exists seller_identity_required_before_approval on public.seller_profiles;
create trigger seller_identity_required_before_approval
before update of status on public.seller_profiles
for each row execute function public.require_verified_seller_identity();
