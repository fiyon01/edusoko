-- EduSoko listings: sale, exchange and giveaway.
create table if not exists public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null check (category in ('textbooks','uniforms','bags','maths_science','stationery','technology','school_equipment','other')),
  condition text not null check (condition in ('new','like_new','good','fair')),
  listing_type text not null check (listing_type in ('sale','exchange','giveaway')),
  price_kes integer,
  negotiable boolean not null default false,
  curriculum text,
  grade_level text,
  subject text,
  brand text,
  item_location text not null,
  image_urls text[] not null default '{}',
  status text not null default 'active' check (status in ('active','reserved','sold','given_away','unavailable','removed','expired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint listing_title_length check (char_length(title) between 5 and 100),
  constraint listing_description_length check (char_length(description) <= 1500),
  constraint listing_location_length check (char_length(item_location) between 2 and 100),
  constraint listing_price_valid check (
    (listing_type = 'sale' and price_kes is not null and price_kes > 0)
    or (listing_type in ('exchange','giveaway') and price_kes is null)
  ),
  constraint listing_images_limit check (cardinality(image_urls) <= 4)
);

create index if not exists listings_active_created_idx
  on public.listings(created_at desc) where status = 'active';
create index if not exists listings_seller_created_idx
  on public.listings(seller_id, created_at desc);
create index if not exists listings_category_active_idx
  on public.listings(category, created_at desc) where status = 'active';
create index if not exists listings_search_idx
  on public.listings using gin (to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(description,'') || ' ' || coalesce(subject,'') || ' ' || coalesce(brand,'')));

create or replace function public.listing_set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
drop trigger if exists listings_set_updated_at on public.listings;
create trigger listings_set_updated_at before update on public.listings
for each row execute function public.listing_set_updated_at();

create or replace function public.guard_listing_changes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) = old.seller_id and not public.is_app_admin() then
    if new.seller_id <> old.seller_id then
      raise exception 'Listing ownership cannot be changed.';
    end if;
    if new.status is distinct from old.status and not (
      (old.status = 'active' and new.status in ('reserved','sold','given_away','unavailable','removed'))
      or (old.status = 'reserved' and new.status in ('active','sold','given_away','unavailable'))
      or (old.status = 'unavailable' and new.status in ('active','removed'))
    ) then
      raise exception 'That listing status change is not allowed.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists listings_guard_changes on public.listings;
create trigger listings_guard_changes before update on public.listings
for each row execute function public.guard_listing_changes();

alter table public.listings enable row level security;
grant select on public.listings to anon, authenticated;
grant insert, update, delete on public.listings to authenticated;

drop policy if exists "Public can view active listings" on public.listings;
create policy "Public can view active listings" on public.listings
for select to anon, authenticated
using (status = 'active' or seller_id = (select auth.uid()) or public.is_app_admin());

drop policy if exists "Email verified sellers create listings" on public.listings;
create policy "Email verified sellers create listings" on public.listings
for insert to authenticated
with check (
  seller_id = (select auth.uid())
  and status = 'active'
  and exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  )
  and exists (
    select 1 from public.seller_profiles s
    where s.user_id = (select auth.uid()) and s.status = 'approved'
  )
);

drop policy if exists "Sellers update their own listings" on public.listings;
create policy "Sellers update their own listings" on public.listings
for update to authenticated
using (seller_id = (select auth.uid()) or public.is_app_admin())
with check (seller_id = (select auth.uid()) or public.is_app_admin());

drop policy if exists "Sellers delete their own listings" on public.listings;
create policy "Sellers delete their own listings" on public.listings
for delete to authenticated
using (seller_id = (select auth.uid()) or public.is_app_admin());

-- Public listing photos are deliberately limited to compressed web images.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images','listing-images',true,4194304,array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view listing photos" on storage.objects;
create policy "Anyone can view listing photos" on storage.objects
for select to anon, authenticated
using (bucket_id = 'listing-images');

drop policy if exists "Sellers upload their listing photos" on storage.objects;
create policy "Sellers upload their listing photos" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Sellers update their listing photos" on storage.objects;
create policy "Sellers update their listing photos" on storage.objects
for update to authenticated
using (bucket_id = 'listing-images' and owner_id = (select auth.uid())::text)
with check (bucket_id = 'listing-images' and owner_id = (select auth.uid())::text);

drop policy if exists "Sellers delete their listing photos" on storage.objects;
create policy "Sellers delete their listing photos" on storage.objects
for delete to authenticated
using (bucket_id = 'listing-images' and owner_id = (select auth.uid())::text);

comment on table public.listings is 'Marketplace listings for school essentials. Payment is arranged directly between buyer and seller; EduSoko does not hold funds.';
