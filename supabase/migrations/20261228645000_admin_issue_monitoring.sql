-- Unified admin monitoring for buyer/seller sale and exchange disputes,
-- plus operational delivery issues. This records who raised each issue.

alter table public.marketplace_transactions
  add column if not exists dispute_raised_by uuid references auth.users(id) on delete set null;

alter table public.exchange_handoffs
  add column if not exists dispute_raised_by uuid references auth.users(id) on delete set null,
  add column if not exists admin_note text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.delivery_requests
  add column if not exists delivery_issue_admin_note text,
  add column if not exists delivery_issue_reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists delivery_issue_reviewed_at timestamptz;

create or replace function public.raise_sale_transaction_issue(
  p_transaction_id uuid,
  p_reason text,
  p_details text default ''
)
returns void language plpgsql security definer set search_path = '' as $$
declare t public.marketplace_transactions%rowtype; admin_row record;
begin
  select * into t from public.marketplace_transactions where id=p_transaction_id for update;
  if not found or auth.uid() not in (t.buyer_id,t.seller_id) then raise exception 'Sale transaction not found.'; end if;
  if t.status in ('completed','cancelled','disputed') then raise exception 'This transaction cannot be disputed in its current state.'; end if;
  if p_reason is null or p_reason not in ('payment_not_received','item_not_received','item_different','other') then raise exception 'Choose a valid issue type.'; end if;
  if char_length(trim(coalesce(p_details,'')))>1000 then raise exception 'Details must be 1,000 characters or fewer.'; end if;
  update public.marketplace_transactions set
    status='disputed',
    payment_status=case when payment_status='confirmed' then 'confirmed' else 'disputed' end,
    dispute_reason=p_reason,
    dispute_details=left(trim(coalesce(p_details,'')),1000),
    dispute_raised_by=auth.uid(),
    admin_note=null,
    reviewed_by=null,
    reviewed_at=null
  where id=t.id;
  for admin_row in select user_id from public.app_admins loop
    perform public.create_notification(admin_row.user_id,'system','Sale dispute submitted',
      'A buyer or seller raised an issue with a sale transaction.',
      '/admin/issues','marketplace_transaction',t.id,auth.uid());
  end loop;
  perform public.create_notification(
    case when auth.uid()=t.buyer_id then t.seller_id else t.buyer_id end,
    'system','Sale needs attention','A participant raised an issue with this sale. Further confirmations are paused.',
    '/account/transactions/'||t.id::text,'marketplace_transaction',t.id,auth.uid());
end;
$$;
revoke all on function public.raise_sale_transaction_issue(uuid,text,text) from public,anon;
grant execute on function public.raise_sale_transaction_issue(uuid,text,text) to authenticated;

create or replace function public.raise_exchange_issue(
  p_handover_id uuid,
  p_reason text,
  p_details text default ''
)
returns void language plpgsql security definer set search_path = '' as $$
declare h public.exchange_handoffs%rowtype; admin_row record;
begin
  select * into h from public.exchange_handoffs where id=p_handover_id for update;
  if not found or auth.uid() not in (h.buyer_id,h.seller_id) then raise exception 'Exchange handover not found.'; end if;
  if h.status<>'awaiting_both' then raise exception 'This exchange cannot be disputed in its current state.'; end if;
  if p_reason not in ('item_not_received','item_different','other') then raise exception 'Choose a valid issue type.'; end if;
  if char_length(trim(coalesce(p_details,'')))>1000 then raise exception 'Details must be 1,000 characters or fewer.'; end if;
  update public.exchange_handoffs set
    status='disputed',
    dispute_reason=p_reason,
    dispute_details=left(trim(coalesce(p_details,'')),1000),
    dispute_raised_by=auth.uid(),
    admin_note=null,
    reviewed_by=null,
    reviewed_at=null
  where id=h.id;
  for admin_row in select user_id from public.app_admins loop
    perform public.create_notification(admin_row.user_id,'system','Exchange dispute submitted',
      'A buyer or seller raised an issue with an exchange handover.',
      '/admin/issues','exchange_handover',h.id,auth.uid());
  end loop;
  perform public.create_notification(
    case when auth.uid()=h.buyer_id then h.seller_id else h.buyer_id end,
    'system','Exchange paused for review','A member raised an issue. Further confirmations are paused.',
    '/account/exchanges/'||h.id::text,'exchange_handover',h.id,auth.uid());
end;
$$;
revoke all on function public.raise_exchange_issue(uuid,text,text) from public,anon;
grant execute on function public.raise_exchange_issue(uuid,text,text) to authenticated;

create or replace function public.admin_review_exchange_issue(
  p_handover_id uuid,
  p_admin_note text
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if char_length(trim(coalesce(p_admin_note,'')))>1000 then raise exception 'Review note must be 1,000 characters or fewer.'; end if;
  update public.exchange_handoffs
  set admin_note=nullif(trim(coalesce(p_admin_note,'')),''),
      reviewed_by=auth.uid(),
      reviewed_at=now()
  where id=p_handover_id and status='disputed';
  if not found then raise exception 'Open exchange issue not found.'; end if;
end;
$$;
revoke all on function public.admin_review_exchange_issue(uuid,text) from public,anon;
grant execute on function public.admin_review_exchange_issue(uuid,text) to authenticated;

create or replace function public.admin_review_delivery_issue(
  p_delivery_request_id uuid,
  p_admin_note text
)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.delivery_requests%rowtype;
begin
  if auth.uid() is null or not public.is_app_admin() then raise exception 'Administrator access required.'; end if;
  if char_length(trim(coalesce(p_admin_note,'')))>1000 then raise exception 'Review note must be 1,000 characters or fewer.'; end if;
  update public.delivery_requests
  set delivery_issue_admin_note=nullif(trim(coalesce(p_admin_note,'')),''),
      delivery_issue_reviewed_by=auth.uid(),
      delivery_issue_reviewed_at=now()
  where id=p_delivery_request_id and status='issue'
  returning * into d;
  if not found then raise exception 'Open delivery issue not found.'; end if;
  perform public.create_notification(d.buyer_id,'system','Delivery issue reviewed',
    'EduSoko operations has reviewed the reported delivery issue. Check your delivery tracking page for updates.',
    '/account/deliveries','delivery_request',d.id,auth.uid());
  perform public.create_notification(d.seller_id,'system','Delivery issue reviewed',
    'EduSoko operations has reviewed the reported delivery issue.',
    '/account/deliveries','delivery_request',d.id,auth.uid());
end;
$$;
revoke all on function public.admin_review_delivery_issue(uuid,text) from public,anon;
grant execute on function public.admin_review_delivery_issue(uuid,text) to authenticated;

comment on column public.marketplace_transactions.dispute_raised_by is 'Participant who raised the sale dispute; allows admin support to distinguish buyer- and seller-raised issues.';
comment on column public.exchange_handoffs.dispute_raised_by is 'Participant who raised the exchange dispute.';
