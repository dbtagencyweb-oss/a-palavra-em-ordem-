begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(7);

select ok(not has_function_privilege('anon', 'public.commit_payment_with_receipt(jsonb,jsonb,jsonb,integer)', 'execute'), 'anonymous users cannot write receipts');
select ok(not has_table_privilege('authenticated', 'public.payment_webhook_events', 'select'), 'signed-in buyers cannot read the ledger');

set local role service_role;
select is(public.commit_payment_with_receipt(
  '{"provider":"hotmart","orderId":"qa-commercial-receipt","product":"fundador","kind":"approved","email":"receipt@example.invalid","at":"2026-12-07T12:00:00Z","amount":1.94,"currency":"BRL","src":"instagram","checkoutSource":"app_home"}',
  public.payment_webhook_snapshot('receipt@example.invalid', true),
  '[{"provider":"hotmart","order_id":"qa-commercial-receipt","email":"receipt@example.invalid","product_code":"fundador","origem":"compra","status":"ativo","starts_at":"2026-12-07T12:00:00Z","preco_fundador":true}]', 500
), 'applied', 'one approved payment commits');
select is((select amount from public.payment_webhook_events where order_id = 'qa-commercial-receipt'), 1.94::numeric, 'record webhook amount instead of the list price');
select is((select currency || ':' || campaign_source || ':' || checkout_source from public.payment_webhook_events where order_id = 'qa-commercial-receipt'), 'BRL:instagram:app_home', 'record currency and first-party origin');
select is((select status from public.entitlements where order_id = 'qa-commercial-receipt'), 'ativo', 'the same transaction grants access');
select is(public.commit_payment_with_receipt(
  '{"provider":"hotmart","orderId":"qa-commercial-receipt","product":"fundador","kind":"approved","email":"receipt@example.invalid","at":"2026-12-07T12:00:00Z","amount":97,"currency":"BRL"}',
  '{}'::jsonb, '[]'::jsonb, 500
) || ':' || (select amount from public.payment_webhook_events where order_id = 'qa-commercial-receipt'),
  'duplicate:1.94', 'redelivery cannot count or reprice the purchase');

select * from finish();
rollback;
