-- Replace opaque ID-suffixed seller URLs with readable, unique slugs.
-- Examples: /seller/kamaa and /seller/kamaa-2 when a name is already taken.
create or replace function public.assign_seller_public_slug()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  base_slug text;
  candidate text;
  suffix integer := 2;
begin
  if new.public_slug is null or btrim(new.public_slug) = '' then
    base_slug := trim(both '-' from regexp_replace(
      lower(coalesce(
        case when new.store_enabled then nullif(new.store_name, '') else null end,
        new.display_name,
        'seller'
      )),
      '[^a-z0-9]+', '-', 'g'
    ));
    base_slug := left(coalesce(nullif(base_slug, ''), 'seller'), 48);

    -- Serialize slug allocation for the same readable name.
    perform pg_advisory_xact_lock(hashtext(base_slug)::bigint);
    candidate := base_slug;

    while exists (
      select 1 from public.seller_profiles p
      where p.public_slug = candidate
        and p.user_id <> new.user_id
    ) loop
      candidate := left(base_slug, 43) || '-' || suffix::text;
      suffix := suffix + 1;
    end loop;

    new.public_slug := candidate;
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

-- Rebuild existing public slugs from seller/store names, without exposing user IDs.
-- The trigger assigns deterministic readable names and adds a small numeric suffix
-- only where two sellers have the same name.
update public.seller_profiles
set public_slug = null
where public_slug is not null;

comment on column public.seller_profiles.public_slug is
'Readable, unique public seller/store URL slug. Duplicate names receive a numeric suffix; no user ID is exposed.';
