alter table public.payment_webhook_events
  add column amount numeric,
  add column currency text,
  add column campaign_source text,
  add column checkout_source text,
  add constraint payment_receipt_amount_currency check (
    (amount is null and currency is null) or
    (amount is not null and amount >= 0 and amount < 10000000000 and
      currency is not null and currency ~ '^[A-Z]{3}$')
  );

comment on column public.payment_webhook_events.amount is
  'Offer price reported by the authenticated Hotmart purchase.price payload, before payment interest and fees.';

-- Reuse the entitlement transaction, advisory lock and deduplication. A receipt write failure
-- rolls back the entitlement change as well. Older webhook versions remain compatible.
create function public.commit_payment_with_receipt(
  p_event jsonb, p_snapshot jsonb, p_rows jsonb, p_seat_limit integer
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  result text := public.commit_payment_webhook(p_event, p_snapshot, p_rows, p_seat_limit);
begin
  if result in ('applied', 'duplicate') and p_event->>'provider' = 'hotmart'
     and p_event->>'kind' in ('approved', 'renewed') then
    update public.payment_webhook_events as receipt
    set amount = coalesce(receipt.amount, (p_event->>'amount')::numeric),
        currency = coalesce(receipt.currency, p_event->>'currency'),
        campaign_source = coalesce(receipt.campaign_source, nullif(left(p_event->>'src', 120), '')),
        checkout_source = coalesce(receipt.checkout_source, nullif(left(p_event->>'checkoutSource', 120), ''))
    where receipt.provider = 'hotmart' and receipt.order_id = p_event->>'orderId'
      and receipt.product_code = p_event->>'product' and receipt.effect = 'paid';
  end if;
  return result;
end;
$$;

revoke execute on function public.commit_payment_with_receipt(jsonb, jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function public.commit_payment_with_receipt(jsonb, jsonb, jsonb, integer) to service_role;
grant update (amount, currency, campaign_source, checkout_source) on public.payment_webhook_events to service_role;
