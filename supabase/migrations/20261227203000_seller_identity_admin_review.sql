-- Admin review controls for encrypted seller identity submissions.
drop policy if exists "Admins update seller identity records" on public.seller_identity_records;
create policy "Admins update seller identity records"
on public.seller_identity_records for update to authenticated
using (public.is_app_admin())
with check (public.is_app_admin());

create or replace function public.review_seller_identity(
  p_user_id uuid,
  p_status text,
  p_reviewer_note text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_status not in ('approved','rejected') then
    raise exception 'Invalid review decision.';
  end if;
  if char_length(trim(coalesce(p_reviewer_note,''))) < 5 then
    raise exception 'A reviewer note is required.';
  end if;

  update public.seller_identity_records
  set status = p_status,
      reviewer_note = left(trim(p_reviewer_note),500),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where user_id = p_user_id;

  if not found then
    raise exception 'Seller identity record not found.';
  end if;

  insert into public.seller_identity_access_events (actor_id, subject_user_id, action)
  values (auth.uid(), p_user_id, p_status);
end;
$$;

revoke all on function public.review_seller_identity(uuid,text,text) from public;
grant execute on function public.review_seller_identity(uuid,text,text) to authenticated;

alter table public.seller_identity_records
  add column if not exists consented_at timestamptz not null default now();

create table if not exists public.seller_identity_access_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id) on delete restrict,
  subject_user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('viewed','approved','rejected')),
  created_at timestamptz not null default now()
);

alter table public.seller_identity_access_events enable row level security;
revoke all on public.seller_identity_access_events from anon, authenticated;
grant insert, select on public.seller_identity_access_events to authenticated;

drop policy if exists "Admins log identity access" on public.seller_identity_access_events;
create policy "Admins log identity access"
on public.seller_identity_access_events for insert to authenticated
with check (public.is_app_admin() and actor_id = (select auth.uid()));

drop policy if exists "Admins read identity access logs" on public.seller_identity_access_events;
create policy "Admins read identity access logs"
on public.seller_identity_access_events for select to authenticated
using (public.is_app_admin());
