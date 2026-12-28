-- Private, minimal last-seen timestamps for marketplace messaging presence.
create table if not exists public.user_presence(
 user_id uuid primary key references auth.users(id) on delete cascade,
 last_seen_at timestamptz not null default now()
);
alter table public.user_presence enable row level security;
revoke all on public.user_presence from anon,authenticated;
grant select on public.user_presence to authenticated;
drop policy if exists "Authenticated members can read basic presence" on public.user_presence;
create policy "Authenticated members can read basic presence" on public.user_presence
 for select to authenticated using (auth.uid() is not null and user_id<>auth.uid());
create or replace function public.touch_user_presence()
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 insert into public.user_presence(user_id,last_seen_at) values(actor,now())
 on conflict(user_id) do update set last_seen_at=excluded.last_seen_at;
end; $$;
revoke all on function public.touch_user_presence() from public,anon;
grant execute on function public.touch_user_presence() to authenticated;
