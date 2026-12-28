-- One-time operator script: grant an existing, email-confirmed EduSoko account admin access.
-- Run in the Supabase SQL Editor using a project owner/admin database session.
-- Safe to rerun: the app_admins primary key prevents duplicate membership.
-- This does not create an auth account or bypass email confirmation.

do $$
declare
  target_user_id uuid;
begin
  select u.id
    into target_user_id
  from auth.users as u
  where lower(u.email) = lower('kamaujonathan54@gmail.com')
    and u.email_confirmed_at is not null
  limit 1;

  if target_user_id is null then
    raise exception
      'No email-confirmed Supabase Auth user found for kamaujonathan54@gmail.com. The user must sign up and confirm their email first.';
  end if;

  insert into public.app_admins (user_id)
  values (target_user_id)
  on conflict (user_id) do nothing;

  raise notice 'Admin membership ensured for kamaujonathan54@gmail.com (user id: %).', target_user_id;
end;
$$;

-- Verify the resulting membership.
select
  u.id as user_id,
  u.email,
  u.email_confirmed_at,
  a.created_at as admin_since
from public.app_admins as a
join auth.users as u on u.id = a.user_id
where lower(u.email) = lower('kamaujonathan54@gmail.com');
