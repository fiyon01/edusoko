-- Email-confirmed sellers can activate their basic seller profile immediately.
-- "approved" here means eligible for ordinary marketplace participation, not identity-verified.
drop policy if exists "Users create their seller profile" on public.seller_profiles;
create policy "Users create their seller profile"
on public.seller_profiles for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and status in ('draft','pending_review','approved')
);

create or replace function public.prevent_seller_status_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) = old.user_id and not public.is_app_admin()
     and new.status is distinct from old.status then
    if new.status = 'approved' and exists (
      select 1 from auth.users u
      where u.id = new.user_id and u.email_confirmed_at is not null
    ) then
      return new;
    end if;
    if old.status = 'rejected' and new.status = 'pending_review' then
      return new;
    end if;
    raise exception 'Seller status can only be changed through the approved account workflow.';
  end if;
  return new;
end;
$$;

comment on column public.seller_profiles.status is
'approved means email-confirmed access to ordinary marketplace selling; optional identity checks grant additional trust privileges and do not control basic seller activation.';
