-- Existing email-confirmed sellers move to basic marketplace access.
update public.seller_profiles s
set status = 'approved'
where s.status in ('draft','pending_review')
and exists (
  select 1 from auth.users u
  where u.id = s.user_id and u.email_confirmed_at is not null
);

-- Never permit listing photo paths to reference another seller's storage folder.
create or replace function public.validate_listing_image_ownership()
returns trigger language plpgsql security definer set search_path = '' as $$
declare image_url text;
begin
  foreach image_url in array coalesce(new.image_urls, '{}') loop
    if image_url not like '%/storage/v1/object/public/listing-images/' || new.seller_id::text || '/%' then
      raise exception 'Listing photos must belong to the listing owner.';
    end if;
  end loop;
  return new;
end;
$$;
drop trigger if exists listings_validate_images on public.listings;
create trigger listings_validate_images before insert or update of image_urls,seller_id on public.listings
for each row execute function public.validate_listing_image_ownership();
