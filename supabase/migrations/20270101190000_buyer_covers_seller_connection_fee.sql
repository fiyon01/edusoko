-- Record who funded a participant's KSh 35 share when the buyer chooses
-- to cover the seller after the response window.
alter table public.connection_fee_payments
  add column if not exists paid_by_user_id uuid references auth.users(id) on delete restrict;

comment on column public.connection_fee_payments.paid_by_user_id is
  'Actual account that funded this participant share; null means payer_id paid their own share.';
