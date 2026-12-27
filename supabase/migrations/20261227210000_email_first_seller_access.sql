-- Ordinary seller listings must not depend on National ID approval.
-- Email confirmation is the baseline account trust requirement; stronger identity checks remain optional.
drop trigger if exists seller_identity_required_before_approval on public.seller_profiles;
drop function if exists public.require_verified_seller_identity();

create or replace function public.require_confirmed_seller_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from auth.users u
    where u.id = new.user_id and u.email_confirmed_at is not null
  ) then
    raise exception 'Please confirm your email address before creating a seller profile.';
  end if;
  return new;
end;
$$;

drop trigger if exists seller_email_confirmation_required on public.seller_profiles;
create trigger seller_email_confirmation_required
before insert or update on public.seller_profiles
for each row execute function public.require_confirmed_seller_email();

comment on function public.require_confirmed_seller_email() is
'Requires email confirmation for seller profile creation and edits. National ID review is not required for ordinary seller access.';
