-- Use the seller's existing shared conversation pin as delivery pickup.
-- The buyer supplies only the drop-off destination; the seller's pin is reused
-- without asking either participant to type the pickup coordinates again.
create or replace function public.request_transaction_delivery_with_shared_pickup(
  p_transaction_id uuid,
  p_dropoff_address text,
  p_dropoff_landmark text default '',
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_seller_pickup_pin_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.marketplace_transactions%rowtype;
  pin public.conversation_location_pins%rowtype;
  delivery_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in is required.'; end if;
  select * into t from public.marketplace_transactions
    where id=p_transaction_id and buyer_id=auth.uid();
  if not found then raise exception 'Only the buyer can request delivery.'; end if;
  if t.conversation_id is null then raise exception 'The seller pickup pin is unavailable for this transaction.'; end if;

  select * into pin from public.conversation_location_pins
    where id=p_seller_pickup_pin_id
      and conversation_id=t.conversation_id
      and created_by=t.seller_id;
  if not found then raise exception 'Ask the seller to share a pickup location in the conversation first.'; end if;

  delivery_id := public.request_transaction_delivery(
    p_transaction_id,p_dropoff_address,p_dropoff_landmark,p_latitude,p_longitude
  );

  insert into public.delivery_locations(
    delivery_request_id,location_type,address_label,landmark,latitude,longitude,created_by
  ) values (
    delivery_id,'pickup',pin.label,pin.landmark,pin.latitude,pin.longitude,t.seller_id
  )
  on conflict (delivery_request_id,location_type) do update set
    address_label=excluded.address_label,landmark=excluded.landmark,
    latitude=excluded.latitude,longitude=excluded.longitude,created_by=excluded.created_by;

  update public.delivery_requests set status='awaiting_quote' where id=delivery_id;
  return delivery_id;
end;
$$;
revoke all on function public.request_transaction_delivery_with_shared_pickup(uuid,text,text,double precision,double precision,uuid) from public,anon;
grant execute on function public.request_transaction_delivery_with_shared_pickup(uuid,text,text,double precision,double precision,uuid) to authenticated;
