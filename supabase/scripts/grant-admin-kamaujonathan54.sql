-- One-time, repeatable bootstrap for the initial EduSoko administrator.
-- Run this manually in the Supabase SQL Editor after the account has signed up
-- and confirmed its email. This does not create an auth user or change credentials.

begin;

do $$
declare
  target_user_id uuid;
begin
  select id
    into target_user_id
  from auth.users
  where lower(email) = lower('kamaujonathan54@gmail.com')
  limit 1;

  if target_user_id is null then
    raise exception
      'No Supabase Auth account exists for kamaujonathan54@gmail.com. The user must sign up first.';
  end if;

  if not exists (
    select 1
    from public.app_admins
    where user_id = target_user_id
  ) then
    insert into public.app_admins (user_id)
    values (target_user_id);
  end if;
end;
$$;

commit;

-- Verify the grant. A row should be returned for the target account.
select u.email, a.user_id
from public.app_admins as a
join auth.users as u on u.id = a.user_id
where lower(u.email) = lower('kamaujonathan54@gmail.com');
