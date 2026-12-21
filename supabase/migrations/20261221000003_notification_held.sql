-- A notification can be prepared when the order is created ("held") and released
-- to the queue when payment is confirmed. This lets the confirmation carry the
-- private order-status link, whose token is only stored hashed on the order.
alter table public.notification drop constraint notification_status_check;
alter table public.notification add constraint notification_status_check
  check (status in ('held', 'queued', 'sending', 'sent', 'failed'));
create index notification_queue_idx on public.notification (status, next_attempt_at);
