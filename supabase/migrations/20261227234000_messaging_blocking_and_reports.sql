-- EduSoko messaging trust and safety: blocking, reporting and moderation.
-- Apply after 20261227233000_sync_message_read_notifications.sql.

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint user_blocks_not_self check (blocker_id <> blocked_user_id),
  constraint user_blocks_unique_pair unique (blocker_id, blocked_user_id)
);
create index if not exists user_blocks_blocked_user_idx
  on public.user_blocks(blocked_user_id, blocker_id);

alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select on public.user_blocks to authenticated;
drop policy if exists "Members can view blocks they created" on public.user_blocks;
create policy "Members can view blocks they created"
  on public.user_blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

create table if not exists public.conversation_reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  reason text not null check (reason in (
    'harassment','scam_or_fraud','asking_for_payment_outside_agreement',
    'spam','unsafe_or_prohibited_item','sharing_sensitive_information','other'
  )),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open','reviewing','actioned','dismissed')),
  admin_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint reports_not_self check (reporter_id <> reported_user_id)
);
create index if not exists conversation_reports_queue_idx
  on public.conversation_reports(status, created_at asc);
create index if not exists conversation_reports_reporter_idx
  on public.conversation_reports(reporter_id, created_at desc);

alter table public.conversation_reports enable row level security;
revoke all on public.conversation_reports from anon, authenticated;
grant select on public.conversation_reports to authenticated;
drop policy if exists "Reporters can view their own reports" on public.conversation_reports;
create policy "Reporters can view their own reports"
  on public.conversation_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_app_admin());

-- Blocking is directional: either participant blocking the other prevents new messages.
create or replace function public.block_conversation_member(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare actor uuid := auth.uid(); target uuid;
begin
  if actor is null then raise exception 'Sign in is required.'; end if;
  select case when buyer_id = actor then seller_id else buyer_id end
    into target
  from public.conversations
  where id = p_conversation_id and actor in (buyer_id, seller_id)
  for update;
  if target is null then raise exception 'Conversation not found.'; end if;
  insert into public.user_blocks(blocker_id, blocked_user_id)
  values (actor, target)
  on conflict (blocker_id, blocked_user_id) do nothing;
end;
$$;
revoke all on function public.block_conversation_member(uuid) from public, anon;
grant execute on function public.block_conversation_member(uuid) to authenticated;

create or replace function public.unblock_member(p_blocked_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  delete from public.user_blocks
  where blocker_id = auth.uid() and blocked_user_id = p_blocked_user_id;
end;
$$;
revoke all on function public.unblock_member(uuid) from public, anon;
grant execute on function public.unblock_member(uuid) to authenticated;

create or replace function public.report_conversation_member(
  p_conversation_id uuid,
  p_reason text,
  p_details text default '',
  p_message_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  target uuid;
  report_id uuid;
  admin_row record;
begin
  if actor is null then raise exception 'Sign in is required.'; end if;
  if p_reason not in (
    'harassment','scam_or_fraud','asking_for_payment_outside_agreement',
    'spam','unsafe_or_prohibited_item','sharing_sensitive_information','other'
  ) then raise exception 'Choose a valid report reason.'; end if;
  if char_length(trim(coalesce(p_details,''))) > 1000 then
    raise exception 'Additional details must be 1,000 characters or fewer.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('conversation-report:' || actor::text,0));
  if (select count(*) from public.conversation_reports
      where reporter_id = actor and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'You have submitted several reports recently. Please try again later.';
  end if;

  select case when buyer_id = actor then seller_id else buyer_id end
    into target
  from public.conversations
  where id = p_conversation_id and actor in (buyer_id, seller_id);
  if target is null then raise exception 'Conversation not found.'; end if;

  if p_message_id is not null and not exists (
    select 1 from public.messages
    where id = p_message_id and conversation_id = p_conversation_id and sender_id = target
  ) then raise exception 'The selected message does not belong to this conversation.'; end if;

  insert into public.conversation_reports(
    conversation_id, reporter_id, reported_user_id, message_id, reason, details
  ) values (
    p_conversation_id, actor, target, p_message_id, p_reason,
    left(trim(coalesce(p_details,'')),1000)
  ) returning id into report_id;

  for admin_row in select user_id from public.app_admins loop
    perform public.create_notification(
      admin_row.user_id,
      'system',
      'New safety report',
      'A member submitted a messaging safety report for review.',
      '/admin/message-reports',
      'conversation_report',
      report_id,
      actor
    );
  end loop;

  return report_id;
end;
$$;
revoke all on function public.report_conversation_member(uuid,text,text,uuid) from public, anon;
grant execute on function public.report_conversation_member(uuid,text,text,uuid) to authenticated;

create or replace function public.review_conversation_report(
  p_report_id uuid,
  p_status text,
  p_admin_note text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  if p_status not in ('reviewing','actioned','dismissed') then
    raise exception 'Invalid moderation status.';
  end if;
  if char_length(trim(coalesce(p_admin_note,''))) > 1000 then
    raise exception 'Admin note must be 1,000 characters or fewer.';
  end if;
  update public.conversation_reports
  set status = p_status,
      admin_note = nullif(trim(coalesce(p_admin_note,'')),''),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_report_id;
  if not found then raise exception 'Report not found.'; end if;
end;
$$;
revoke all on function public.review_conversation_report(uuid,text,text) from public, anon;
grant execute on function public.review_conversation_report(uuid,text,text) to authenticated;

-- Enforce blocks in the database, including requests made outside the UI.
create or replace function public.start_listing_conversation(p_listing_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  item public.listings%rowtype;
  conversation_id uuid;
begin
  if actor is null then raise exception 'Sign in to contact this seller.'; end if;
  select * into item from public.listings where id = p_listing_id;
  if not found or item.status <> 'active' then
    raise exception 'This product is no longer available.';
  end if;
  if item.seller_id = actor then
    raise exception 'You cannot message yourself about your own product.';
  end if;
  if not exists (
    select 1 from auth.users u
    where u.id = actor and u.email_confirmed_at is not null
  ) then raise exception 'Confirm your email before sending a message.'; end if;
  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = actor and b.blocked_user_id = item.seller_id)
       or (b.blocker_id = item.seller_id and b.blocked_user_id = actor)
  ) then raise exception 'Messaging is unavailable between these accounts.'; end if;

  insert into public.conversations(
    listing_id,buyer_id,seller_id,buyer_last_read_at,last_message_at
  ) values (p_listing_id,actor,item.seller_id,now(),null)
  on conflict (listing_id,buyer_id) do update set updated_at = now()
  returning id into conversation_id;
  return conversation_id;
end;
$$;
revoke all on function public.start_listing_conversation(uuid) from public, anon;
grant execute on function public.start_listing_conversation(uuid) to authenticated;

create or replace function public.send_conversation_message(
  p_conversation_id uuid,
  p_body text,
  p_client_message_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  conv public.conversations%rowtype;
  message_id uuid;
  clean_body text := trim(coalesce(p_body,''));
begin
  if actor is null then raise exception 'Sign in to send a message.'; end if;
  if char_length(clean_body) < 1 or char_length(clean_body) > 2000 then
    raise exception 'Messages must be between 1 and 2,000 characters.';
  end if;
  if p_client_message_id is null then raise exception 'Message reference is required.'; end if;

  select * into conv
  from public.conversations
  where id = p_conversation_id
  for update;
  if not found or actor not in (conv.buyer_id, conv.seller_id) then
    raise exception 'Conversation not found.';
  end if;

  if exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = actor and b.blocked_user_id =
      case when actor = conv.buyer_id then conv.seller_id else conv.buyer_id end)
       or (b.blocker_id =
      case when actor = conv.buyer_id then conv.seller_id else conv.buyer_id end
      and b.blocked_user_id = actor)
  ) then raise exception 'You cannot send messages in this conversation.'; end if;

  -- Preserve idempotent retries without charging the rate limit twice.
  select id into message_id
  from public.messages
  where sender_id = actor and client_message_id = p_client_message_id;
  if message_id is not null then return message_id; end if;

  perform pg_advisory_xact_lock(hashtextextended(actor::text,0));
  if (
    select count(*) from public.messages
    where sender_id = actor and created_at > now() - interval '1 minute'
  ) >= 20 then
    raise exception 'You are sending messages too quickly. Please wait a moment.';
  end if;

  insert into public.messages(
    conversation_id,sender_id,client_message_id,body
  ) values (conv.id,actor,p_client_message_id,clean_body)
  returning id into message_id;

  update public.conversations
  set last_message_preview = left(clean_body,160),
      last_message_at = now(),
      last_message_sender_id = actor,
      updated_at = now(),
      buyer_last_read_at = case when actor = conv.buyer_id then now() else buyer_last_read_at end,
      seller_last_read_at = case when actor = conv.seller_id then now() else seller_last_read_at end
  where id = conv.id;
  return message_id;
end;
$$;
revoke all on function public.send_conversation_message(uuid,text,uuid) from public, anon;
grant execute on function public.send_conversation_message(uuid,text,uuid) to authenticated;

-- Administrators can retrieve limited conversation evidence only for reported threads.
create or replace function public.get_conversation_report_evidence(p_report_ids uuid[])
returns table(
  report_id uuid,
  message_id uuid,
  sender_id uuid,
  body text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_app_admin() then
    raise exception 'Administrator access required.';
  end if;
  return query
    select r.id, m.id, m.sender_id, m.body, m.created_at
    from public.conversation_reports r
    cross join lateral (
      select msg.id, msg.sender_id, msg.body, msg.created_at
      from public.messages msg
      where msg.conversation_id = r.conversation_id
        and (
          r.message_id is null
          or msg.id = r.message_id
          or msg.created_at between
            (select target.created_at - interval '10 minutes'
             from public.messages target where target.id = r.message_id)
            and
            (select target.created_at + interval '10 minutes'
             from public.messages target where target.id = r.message_id)
        )
      order by (msg.id = r.message_id) desc, msg.created_at desc
      limit 20
    ) m
    where r.id = any(coalesce(p_report_ids, array[]::uuid[]))
    order by r.created_at desc, m.created_at asc;
end;
$$;
revoke all on function public.get_conversation_report_evidence(uuid[]) from public, anon;
grant execute on function public.get_conversation_report_evidence(uuid[]) to authenticated;

comment on table public.user_blocks is 'Directional member blocks; either direction prevents new messages.';
comment on table public.conversation_reports is 'Private member-submitted reports reviewed by authorised EduSoko administrators.';
