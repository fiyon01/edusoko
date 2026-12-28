create table if not exists public.saved_listings (
  user_id uuid not null references auth.users(id) on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, listing_id)
);
create index if not exists saved_listings_user_created_idx
  on public.saved_listings(user_id, created_at desc);
alter table public.saved_listings enable row level security;
drop policy if exists "Users can view their saved listings" on public.saved_listings;
create policy "Users can view their saved listings"
  on public.saved_listings for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Users can save their own listings" on public.saved_listings;
create policy "Users can save their own listings"
  on public.saved_listings for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.listings l
      where l.id = listing_id and l.status = 'active' and l.seller_id <> auth.uid()
    )
  );
drop policy if exists "Users can remove their saved listings" on public.saved_listings;
create policy "Users can remove their saved listings"
  on public.saved_listings for delete to authenticated
  using (auth.uid() = user_id);
