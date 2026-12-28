-- EduSoko KSh 50 connection-fee ledger.
-- A successful fee unlocks contact/location sharing for one buyer + conversation.
-- Item payments remain direct between buyer and seller.
create table if not exists public.connection_fee_payments (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete restrict,
  listing_id uuid not null references public.listings(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  amount_kes integer not null default 50 check (amount_kes = 50),
  provider text not null default 'mpesa' check (provider = 'mpesa'),
  status text not null default 'pending' check (status in ('pending','initiated','paid','failed','expired','refunded')),
  phone_number text not null check (phone_number ~ '^254[17][0-9]{8}$'),
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_timestamp text,
  mpesa_receipt_number text unique,
  result_code text,
  result_description text,
  initiated_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint connection_fee_participants_distinct check (buyer_id <> seller_id)
);
create unique index if not exists connection_fee_one_paid_per_buyer_conversation
  on public.connection_fee_payments(buyer_id,conversation_id) where status='paid';
create unique index if not exists connection_fee_one_open_attempt_per_conversation
  on public.connection_fee_payments(buyer_id,conversation_id) where status in ('pending','initiated');
create index if not exists connection_fee_payment_lookup
  on public.connection_fee_payments(conversation_id,buyer_id,created_at desc);
alter table public.connection_fee_payments enable row level security;
revoke all on public.connection_fee_payments from anon,authenticated;
grant select on public.connection_fee_payments to authenticated;
drop policy if exists "Connection participants can view own fee payment" on public.connection_fee_payments;
create policy "Connection participants can view own fee payment"
  on public.connection_fee_payments for select to authenticated
  using (auth.uid() in (buyer_id,seller_id) or public.is_app_admin());

create or replace function public.connection_fee_status(p_conversation_id uuid)
returns table(is_unlocked boolean,payment_status text,paid_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); conv public.conversations%rowtype; item public.listings%rowtype;
begin
 if actor is null then raise exception 'Sign in is required.'; end if;
 select * into conv from public.conversations where id=p_conversation_id;
 if not found or actor not in(conv.buyer_id,conv.seller_id) then raise exception 'Conversation not found.'; end if;
 select * into item from public.listings where id=conv.listing_id;
 if not found then raise exception 'Listing not found.'; end if;
 if item.listing_type not in ('sale','exchange') then
   return query select true,'not_required'::text,null::timestamptz; return;
 end if;
 if exists(select 1 from public.connection_fee_payments p
   where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id and p.status='paid') then
   return query select true,'paid'::text,
     (select p.paid_at from public.connection_fee_payments p where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id and p.status='paid' order by p.paid_at desc limit 1);
 else
   return query select false,
     coalesce((select p.status from public.connection_fee_payments p where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id order by p.created_at desc limit 1),'unpaid'),
     null::timestamptz;
 end if;
end;
$$;
revoke all on function public.connection_fee_status(uuid) from public,anon;
grant execute on function public.connection_fee_status(uuid) to authenticated;

create or replace function public.guard_unpaid_contact_sharing()
returns trigger language plpgsql set search_path='' as $$
declare conv public.conversations%rowtype; item public.listings%rowtype;
begin
 select * into conv from public.conversations where id=new.conversation_id;
 select * into item from public.listings where id=conv.listing_id;
 if item.listing_type in ('sale','exchange')
   and not exists(select 1 from public.connection_fee_payments p
     where p.conversation_id=conv.id and p.buyer_id=conv.buyer_id and p.status='paid')
   and (
     new.body ~* '(https?://|www[.])'
     or new.body ~* '(([+]254|254)(7|1)[0-9]{8}|0(7|1)[0-9]{8})'
     or new.body ~* '(whatsapp|wa[.]me|call me|text me|my number|pin location|share location|google maps|maps[.]app)'
     or new.body ~* '(-?[0-9]{1,2}[.][0-9]{4,}[,[:space:]]+-?[0-9]{1,3}[.][0-9]{4,})'
   ) then
   raise exception 'Unlock contact and location sharing with the KSh 50 connection fee before sharing phone numbers, links or map coordinates.';
 end if;
 return new;
end;
$$;
drop trigger if exists messages_guard_unpaid_contact_sharing on public.messages;
create trigger messages_guard_unpaid_contact_sharing
before insert on public.messages for each row execute function public.guard_unpaid_contact_sharing();

comment on table public.connection_fee_payments is
 'KSh 50 buyer-paid M-Pesa connection fee. Never use this ledger for item purchase money.';
