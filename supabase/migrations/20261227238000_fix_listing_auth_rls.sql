-- Avoid querying auth.users directly from an authenticated RLS policy.
-- The policy helper runs with its owner privileges and exposes only the
-- current user's email-confirmation boolean (never auth user records).
create or replace function public.is_current_user_email_confirmed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
  );
$$;

revoke all on function public.is_current_user_email_confirmed() from public;
grant execute on function public.is_current_user_email_confirmed() to authenticated;

drop policy if exists "Email verified sellers create listings" on public.listings;
create policy "Email verified sellers create listings"
on public.listings
for insert
to authenticated
with check (
  seller_id = (select auth.uid())
  and status = 'active'
  and (select public.is_current_user_email_confirmed())
  and exists (
    select 1
    from public.seller_profiles s
    where s.user_id = (select auth.uid())
      and s.status = 'approved'
  )
);

comment on function public.is_current_user_email_confirmed() is
'Returns only whether the current authenticated user has confirmed their email; uses a SECURITY DEFINER lookup so RLS policies do not need direct auth.users privileges.';
