-- Public seller pages and optional business storefronts.
alter table public.seller_profiles
  add column if not exists public_slug text,
  add column if not exists store_enabled boolean not null default false,
  add column if not exists store_name text,
  add column if not exists store_description text;

create unique index if not exists seller_profiles_public_slug_uidx
  on public.seller_profiles(public_slug)
  where public_slug is not null;

create or replace function public.assign_seller_public_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  base_slug text;
begin
  if new.public_slug is null or btrim(new.public_slug) = '' then
    base_slug := trim(both '-' from regexp_replace(lower(coalesce(new.display_name, 'seller')), '[^a-z0-9]+', '-', 'g'));
    if base_slug = '' then base_slug := 'seller'; end if;
    new.public_slug := left(base_slug, 48) || '-' || left(replace(new.user_id::text, '-', ''), 8);
  end if;

  if new.store_enabled and new.seller_type not in ('bookshop','school_supplier','registered_business') then
    raise exception 'Only bookshops, school suppliers and registered businesses can publish a business store.';
  end if;
  if new.store_name is not null and char_length(new.store_name) > 100 then
    raise exception 'Store name must be 100 characters or fewer.';
  end if;
  if new.store_description is not null and char_length(new.store_description) > 500 then
    raise exception 'Store description must be 500 characters or fewer.';
  end if;
  return new;
end;
$$;

drop trigger if exists seller_public_slug_assign on public.seller_profiles;
create trigger seller_public_slug_assign
before insert or update of display_name, seller_type, public_slug, store_enabled, store_name, store_description
on public.seller_profiles
for each row execute function public.assign_seller_public_slug();

update public.seller_profiles
set public_slug = trim(both '-' from regexp_replace(lower(coalesce(display_name, 'seller')), '[^a-z0-9]+', '-', 'g')) || '-' || left(replace(user_id::text, '-', ''), 8)
where public_slug is null or btrim(public_slug) = '';

grant select on public.seller_profiles to anon;

comment on column public.seller_profiles.public_slug is 'Shareable public seller page identifier; does not expose private contact or identity data.';
comment on column public.seller_profiles.store_enabled is 'Whether an eligible business seller publishes a branded storefront.';
