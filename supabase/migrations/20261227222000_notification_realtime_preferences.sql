-- Respect in-app notification preferences and enable Supabase Realtime delivery.
create or replace function public.create_notification(
  p_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_href text,
  p_entity_type text default null,
  p_entity_id uuid default null,
  p_actor_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare new_id uuid;
begin
  if p_user_id is null or p_user_id = p_actor_id then return null; end if;
  if exists (
    select 1 from public.notification_preferences np
    where np.user_id = p_user_id and np.in_app_enabled = false
  ) then return null; end if;
  insert into public.notifications(user_id, actor_id, type, title, body, href, entity_type, entity_id)
  values (p_user_id, p_actor_id, p_type, left(p_title,120), left(coalesce(p_body,''),300),
          case when p_href like '/%' and p_href not like '//%' then p_href else '/account' end,
          p_entity_type, p_entity_id)
  returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.create_notification(uuid,text,text,text,text,text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.create_notification(uuid,text,text,text,text,text,uuid,uuid) to service_role;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
