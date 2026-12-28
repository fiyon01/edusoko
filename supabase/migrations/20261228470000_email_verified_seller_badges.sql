alter table public.profiles
 add column if not exists email_verified boolean not null default false;

create or replace function public.sync_profile_email_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
 insert into public.profiles (id,full_name,account_type,email_verified)
 values (
  new.id,
  coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'),''),''),
  case when new.raw_user_meta_data ->> 'account_type'='seller' then 'seller' else 'buyer' end,
  new.email_confirmed_at is not null
 )
 on conflict (id) do update
 set email_verified=excluded.email_verified;
 return new;
end;
$$;

drop trigger if exists sync_profile_email_confirmation on auth.users;
create trigger sync_profile_email_confirmation
after insert or update of email_confirmed_at on auth.users
for each row execute function public.sync_profile_email_confirmation();

update public.profiles p
set email_verified=(u.email_confirmed_at is not null)
from auth.users u
where u.id=p.id;
