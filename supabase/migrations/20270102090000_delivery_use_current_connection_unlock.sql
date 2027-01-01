-- Keep delivery requests aligned with the current two-sided connection-unlock rules.
-- The previous implementation checked only the legacy KSh 50 buyer payment row.
-- Current connections may be unlocked by the two KSh 35 participant payments.
create or replace function public.request_transaction_delivery(
  p_transaction_id uuid,
  p_dropoff_address text,
  p_dropoff_landmark text default '',
  p_latitude double precision default null,
  p_longitude double precision default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.marketplace_transactions%rowtype;
  delivery_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required.';
  end if;

  select * into t
  from public.marketplace_transactions
  where id = p_transaction_id
  for update;

  if not found or t.buyer_id <> auth.uid() then
    raise exception 'Only the buyer can request delivery.';
  end if;

  if t.status in ('completed', 'cancelled', 'disputed') then
    raise exception 'Delivery cannot be requested for this transaction.';
  end if;

  -- This is the canonical gate used by the current messaging/contact flow.
  -- It supports grandfathered KSh 50 unlocks and the current two-sided KSh 35 unlock.
  if t.conversation_id is null
     or not public.conversation_connection_unlocked(t.conversation_id) then
    raise exception 'Both participants must unlock this conversation before requesting delivery.';
  end if;

  if char_length(trim(coalesce(p_dropoff_address, ''))) < 4
     or char_length(trim(p_dropoff_address)) > 240 then
    raise exception 'Enter a clear delivery destination.';
  end if;

  if char_length(coalesce(p_dropoff_landmark, '')) > 240 then
    raise exception 'Landmark must be 240 characters or fewer.';
  end if;

  if (p_latitude is null) <> (p_longitude is null) then
    raise exception 'Provide both map coordinates or leave both blank.';
  end if;

  insert into public.delivery_requests(transaction_id, buyer_id, seller_id, status)
  values (t.id, t.buyer_id, t.seller_id, 'requested')
  on conflict (transaction_id) do update
    set updated_at = now()
    where public.delivery_requests.status in ('requested', 'awaiting_quote', 'quote_declined')
  returning id into delivery_id;

  if delivery_id is null then
    raise exception 'A delivery request already exists and can no longer be changed.';
  end if;

  update public.delivery_requests
  set status = 'requested',
      quote_kes = null,
      quote_note = '',
      quoted_by = null,
      quoted_at = null,
      buyer_quote_accepted_at = null,
      seller_quote_accepted_at = null,
      seller_package_ready_at = null,
      seller_package_ready_by = null,
      seller_package_ready_note = '',
      delivery_payment_status = 'unpaid',
      delivery_payment_reference = null,
      delivery_payment_paid_at = null,
      route_distance_km = null,
      quote_base_fee_kes = null,
      quote_distance_fee_kes = null,
      quote_adjustment_kes = null,
      quote_minimum_fare_kes = null,
      quote_pricing_version = null
  where id = delivery_id;

  insert into public.delivery_locations(
    delivery_request_id, location_type, address_label, landmark,
    latitude, longitude, created_by
  )
  values (
    delivery_id, 'dropoff', trim(p_dropoff_address),
    trim(coalesce(p_dropoff_landmark, '')), p_latitude, p_longitude, auth.uid()
  )
  on conflict (delivery_request_id, location_type) do update
    set address_label = excluded.address_label,
        landmark = excluded.landmark,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        created_by = excluded.created_by;

  perform public.create_notification(
    t.seller_id,
    'system',
    'Delivery requested',
    'The buyer requested optional motorcycle delivery. The seller pickup point already shared in the conversation will be used. The timing and method of item payment remain between you and the buyer.',
    '/account/transactions/' || t.id::text,
    'delivery_request',
    delivery_id,
    t.buyer_id
  );

  return delivery_id;
end;
$$;

revoke all on function public.request_transaction_delivery(uuid, text, text, double precision, double precision) from public, anon;
grant execute on function public.request_transaction_delivery(uuid, text, text, double precision, double precision) to authenticated;
