-- Category-specific listing metadata. A calculator is not a curriculum-bound textbook.
alter table public.listings
  add column if not exists item_variant text;

alter table public.listings
  add constraint listings_item_variant_length
  check (item_variant is null or char_length(item_variant) <= 60);

comment on column public.listings.item_variant is
  'Optional category-specific item type, e.g. calculator, geometry set, school uniform or laptop. Not required for every category.';

alter table public.listings
  drop constraint if exists listings_category_check;

alter table public.listings
  add constraint listings_category_check
  check (category in ('textbooks','uniforms','bags','maths_science','calculators','stationery','technology','school_equipment','other'));
