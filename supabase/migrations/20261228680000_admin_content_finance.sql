-- Admin-managed marketplace hero, offer banners and verified platform-fee reporting.

create table if not exists public.marketplace_homepage_settings (
  id boolean primary key default true check (id),
  hero_image_url text,
  hero_headline text not null default 'Find what they need.',
  hero_description text not null default 'Shop textbooks, uniforms, calculators and more from sellers across Kenya.',
  hero_cta_label text not null default 'Explore listings',
  hero_cta_url text not null default '/search',
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.marketplace_homepage_settings(id) values(true) on conflict(id) do nothing;

create table if not exists public.marketplace_offer_banners (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 2 and 100),
  description text not null default '' check (char_length(description) <= 180),
  image_url text not null,
  target_url text not null default '/search',
  is_active boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  sort_order integer not null default 0,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_offer_banners_schedule_check check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists marketplace_offer_banners_live_idx
  on public.marketplace_offer_banners(is_active,sort_order,created_at desc);

alter table public.marketplace_homepage_settings enable row level security;
alter table public.marketplace_offer_banners enable row level security;
revoke all on public.marketplace_homepage_settings,public.marketplace_offer_banners from anon,authenticated;
grant select on public.marketplace_homepage_settings,public.marketplace_offer_banners to anon,authenticated;
grant insert,update,delete on public.marketplace_homepage_settings,public.marketplace_offer_banners to authenticated;

drop policy if exists "Public reads marketplace homepage settings" on public.marketplace_homepage_settings;
create policy "Public reads marketplace homepage settings" on public.marketplace_homepage_settings
for select to anon,authenticated using (true);
drop policy if exists "Admins manage marketplace homepage settings" on public.marketplace_homepage_settings;
create policy "Admins manage marketplace homepage settings" on public.marketplace_homepage_settings
for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());

drop policy if exists "Public reads active marketplace offer banners" on public.marketplace_offer_banners;
create policy "Public reads active marketplace offer banners" on public.marketplace_offer_banners
for select to anon,authenticated using (
  is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
);
drop policy if exists "Admins manage marketplace offer banners" on public.marketplace_offer_banners;
create policy "Admins manage marketplace offer banners" on public.marketplace_offer_banners
for all to authenticated using (public.is_app_admin()) with check (public.is_app_admin());

-- Public image delivery; writes are restricted to authenticated administrators.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('marketplace-promotions','marketplace-promotions',true,8388608,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=8388608,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "Public reads marketplace promotion images" on storage.objects;
create policy "Public reads marketplace promotion images" on storage.objects
for select to anon,authenticated using (bucket_id='marketplace-promotions');
drop policy if exists "Admins upload marketplace promotion images" on storage.objects;
create policy "Admins upload marketplace promotion images" on storage.objects
for insert to authenticated with check (bucket_id='marketplace-promotions' and public.is_app_admin());
drop policy if exists "Admins update marketplace promotion images" on storage.objects;
create policy "Admins update marketplace promotion images" on storage.objects
for update to authenticated using (bucket_id='marketplace-promotions' and public.is_app_admin())
with check (bucket_id='marketplace-promotions' and public.is_app_admin());
drop policy if exists "Admins delete marketplace promotion images" on storage.objects;
create policy "Admins delete marketplace promotion images" on storage.objects
for delete to authenticated using (bucket_id='marketplace-promotions' and public.is_app_admin());

create or replace function public.admin_platform_financial_overview(
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_from is not null and p_to is not null and p_to <= p_from then
    raise exception 'The end date must be after the start date.';
  end if;

  select jsonb_build_object(
    'summary',(
      select jsonb_build_object(
        'connection_collected_kes',coalesce(sum(amount_kes) filter(where purpose='connection_fee' and status='paid'),0),
        'delivery_collected_kes',coalesce(sum(amount_kes) filter(where purpose='delivery_fee' and status='paid'),0),
        'total_collected_kes',coalesce(sum(amount_kes) filter(where status='paid'),0),
        'connection_paid_count',count(*) filter(where purpose='connection_fee' and status='paid'),
        'delivery_paid_count',count(*) filter(where purpose='delivery_fee' and status='paid'),
        'paid_count',count(*) filter(where status='paid'),
        'pending_count',count(*) filter(where status in ('pending','initiated')),
        'failed_count',count(*) filter(where status='failed')
      )
      from public.platform_payment_attempts
      where (p_from is null or created_at >= p_from) and (p_to is null or created_at < p_to)
    ),
    'payments',coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select a.id,a.purpose,a.amount_kes,a.currency,a.reference,a.status,a.provider_message,
          a.created_at,a.paid_at,a.payer_id,coalesce(p.full_name,'EduSoko member') as payer_name
        from public.platform_payment_attempts a
        left join public.profiles p on p.id=a.payer_id
        where (p_from is null or a.created_at >= p_from) and (p_to is null or a.created_at < p_to)
        order by a.created_at desc limit 500
      ) x
    ),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_platform_financial_overview(timestamptz,timestamptz) from public,anon;
grant execute on function public.admin_platform_financial_overview(timestamptz,timestamptz) to authenticated;

comment on table public.marketplace_homepage_settings is 'Admin-managed buyer marketplace hero content. A single settings row controls the active hero.';
comment on table public.marketplace_offer_banners is 'Admin-managed buyer homepage promotional banners with optional start/end scheduling.';
comment on function public.admin_platform_financial_overview(timestamptz,timestamptz) is 'Admin-only verified Paystack platform-fee totals and payment ledger; excludes buyer-to-seller item payments.';
