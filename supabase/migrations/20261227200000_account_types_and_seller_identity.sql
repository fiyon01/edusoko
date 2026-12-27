-- EduSoko account intent and encrypted seller identity verification.
alter table public.profiles
  add column if not exists account_type text not null default 'buyer'
  check (account_type in ('buyer','seller'));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, account_type)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    case when new.raw_user_meta_data ->> 'account_type' = 'seller' then 'seller' else 'buyer' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create table if not exists public.seller_identity_records (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_id text not null,
  iv text not null,
  auth_tag text not null,
  last_four text not null check (last_four ~ '^[0-9]{4}$'),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewer_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

alter table public.seller_identity_records enable row level security;
revoke all on public.seller_identity_records from anon, authenticated;
grant select on public.seller_identity_records to authenticated;

drop policy if exists "Admins read seller identity records" on public.seller_identity_records;
create policy "Admins read seller identity records"
on public.seller_identity_records for select to authenticated
using (public.is_app_admin());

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
    (user_id, encrypted_id, iv, auth_tag, last_four, status, reviewer_note, reviewed_by, submitted_at, reviewed_at)
  values
    (current_user_id, p_encrypted_id, p_iv, p_auth_tag, p_last_four, 'pending', null, null, now(), null)
  on conflict (user_id) do update set
    encrypted_id = excluded.encrypted_id,
    iv = excluded.iv,
    auth_tag = excluded.auth_tag,
    last_four = excluded.last_four,
    status = 'pending',
    reviewer_note = null,
    reviewed_by = null,
    submitted_at = now(),
    reviewed_at = null;
end;
$$;

revoke all on function public.save_seller_identity(text,text,text,text) from public;
grant execute on function public.save_seller_identity(text,text,text,text) to authenticated;

create or replace function public.get_my_seller_identity_status()
returns table(status text, last_four text, submitted_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.status, r.last_four, r.submitted_at
  from public.seller_identity_records r
  where r.user_id = (select auth.uid());
$$;

revoke all on function public.get_my_seller_identity_status() from public;
grant execute on function public.get_my_seller_identity_status() to authenticated;

comment on table public.seller_identity_records is
'Encrypted Kenyan National ID for seller identity verification only. Never expose ID numbers publicly. Encryption key is server-only.';
