-- Include historical Daraja M-Pesa connection fees without double-counting
-- Paystack connection payments, which are mirrored in connection_fee_payments.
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
        'connection_collected_kes',
          coalesce((select sum(a.amount_kes) from public.platform_payment_attempts a
            where a.purpose='connection_fee' and a.status='paid'
              and (p_from is null or coalesce(a.paid_at,a.created_at)>=p_from)
              and (p_to is null or coalesce(a.paid_at,a.created_at)<p_to)),0)
          + coalesce((select sum(c.amount_kes) from public.connection_fee_payments c
            where c.provider='mpesa' and c.status='paid'
              and not exists(select 1 from public.platform_payment_attempts a where a.connection_fee_payment_id=c.id)
              and (p_from is null or coalesce(c.paid_at,c.created_at)>=p_from)
              and (p_to is null or coalesce(c.paid_at,c.created_at)<p_to)),0),
        'delivery_collected_kes',coalesce(sum(a.amount_kes) filter(where a.purpose='delivery_fee' and a.status='paid'),0),
        'total_collected_kes',
          coalesce((select sum(a.amount_kes) from public.platform_payment_attempts a
            where a.status='paid' and (p_from is null or coalesce(a.paid_at,a.created_at)>=p_from)
              and (p_to is null or coalesce(a.paid_at,a.created_at)<p_to)),0)
          + coalesce((select sum(c.amount_kes) from public.connection_fee_payments c
            where c.provider='mpesa' and c.status='paid'
              and not exists(select 1 from public.platform_payment_attempts a where a.connection_fee_payment_id=c.id)
              and (p_from is null or coalesce(c.paid_at,c.created_at)>=p_from)
              and (p_to is null or coalesce(c.paid_at,c.created_at)<p_to)),0),
        'connection_paid_count',
          (select count(*) from public.platform_payment_attempts a where a.purpose='connection_fee' and a.status='paid'
            and (p_from is null or coalesce(a.paid_at,a.created_at)>=p_from) and (p_to is null or coalesce(a.paid_at,a.created_at)<p_to))
          + (select count(*) from public.connection_fee_payments c where c.provider='mpesa' and c.status='paid'
            and not exists(select 1 from public.platform_payment_attempts a where a.connection_fee_payment_id=c.id)
            and (p_from is null or coalesce(c.paid_at,c.created_at)>=p_from) and (p_to is null or coalesce(c.paid_at,c.created_at)<p_to)),
        'delivery_paid_count',count(*) filter(where a.purpose='delivery_fee' and a.status='paid'),
        'paid_count',count(*) filter(where a.status='paid')
          + (select count(*) from public.connection_fee_payments c where c.provider='mpesa' and c.status='paid'
            and not exists(select 1 from public.platform_payment_attempts a where a.connection_fee_payment_id=c.id)
            and (p_from is null or coalesce(c.paid_at,c.created_at)>=p_from) and (p_to is null or coalesce(c.paid_at,c.created_at)<p_to)),
        'pending_count',count(*) filter(where a.status in ('pending','initiated')),
        'failed_count',count(*) filter(where a.status='failed')
      )
      from public.platform_payment_attempts a
      where (p_from is null or (case when a.status='paid' then coalesce(a.paid_at,a.created_at) else a.created_at end)>=p_from)
        and (p_to is null or (case when a.status='paid' then coalesce(a.paid_at,a.created_at) else a.created_at end)<p_to)
    ),
    'payments',coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (
        select a.id,a.purpose,a.amount_kes,a.currency,a.reference,a.status,a.provider_message,
          a.created_at,a.paid_at,a.payer_id,coalesce(p.full_name,'EduSoko member') as payer_name
        from public.platform_payment_attempts a
        left join public.profiles p on p.id=a.payer_id
        where (p_from is null or (case when a.status='paid' then coalesce(a.paid_at,a.created_at) else a.created_at end)>=p_from)
          and (p_to is null or (case when a.status='paid' then coalesce(a.paid_at,a.created_at) else a.created_at end)<p_to)
        union all
        select c.id,'connection_fee'::text,c.amount_kes,'KES'::text,
          coalesce(c.mpesa_receipt_number,c.checkout_request_id,c.id::text),
          c.status,'Legacy M-Pesa payment confirmed',c.created_at,c.paid_at,c.buyer_id,
          coalesce(p.full_name,'EduSoko member')
        from public.connection_fee_payments c
        left join public.profiles p on p.id=c.buyer_id
        where c.provider='mpesa' and c.status='paid'
          and not exists(select 1 from public.platform_payment_attempts a where a.connection_fee_payment_id=c.id)
          and (p_from is null or coalesce(c.paid_at,c.created_at)>=p_from)
          and (p_to is null or coalesce(c.paid_at,c.created_at)<p_to)
        order by created_at desc limit 500
      ) x
    ),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
revoke all on function public.admin_platform_financial_overview(timestamptz,timestamptz) from public,anon;
grant execute on function public.admin_platform_financial_overview(timestamptz,timestamptz) to authenticated;
