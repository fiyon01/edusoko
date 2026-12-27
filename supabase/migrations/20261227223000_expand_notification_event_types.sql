-- Reserve event types for the shared marketplace notification pipeline.
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'giveaway_request_received','giveaway_request_selected','giveaway_request_declined',
  'giveaway_reservation_cancelled','giveaway_handover_confirmed',
  'listing_status_changed','listing_moderated','listing_expiring',
  'message_received','offer_received','transaction_update','system'
));
