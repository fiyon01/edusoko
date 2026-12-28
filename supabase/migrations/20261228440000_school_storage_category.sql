-- Add a dedicated category for common school storage items in Kenya.
alter table public.listings drop constraint if exists listings_category_check;
alter table public.listings add constraint listings_category_check
  check (category in ('textbooks','uniforms','bags','maths_science','calculators','stationery','technology','school_equipment','school_storage','other'));
create index if not exists listings_school_storage_active_idx
  on public.listings(created_at desc) where status = 'active' and category = 'school_storage';
