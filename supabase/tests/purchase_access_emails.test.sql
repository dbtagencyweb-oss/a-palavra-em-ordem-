begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(9);

insert into public.payment_webhook_events (provider, order_id, product_code, effect, occurred_at) values
  ('hotmart', 'qa-first-access', 'fundador', 'paid', now()),
  ('hotmart', 'qa-first-access', 'anual', 'paid', now()),
  ('hotmart', 'qa-first-access-refunded', 'fundador', 'paid', now()),
  ('hotmart', 'qa-ignored', 'mapa-impresso', 'paid', now()),
  ('hotmart', 'qa-ignored', 'fundador', 'refunded', now()),
  ('kiwify', 'qa-ignored', 'fundador', 'paid', now());

insert into public.entitlements (email, product_code, origem, status, provider, order_id, expires_at) values
  ('first-access@example.invalid', 'fundador', 'compra', 'ativo', 'hotmart', 'qa-first-access', now() + interval '1 year'),
  ('refunded@example.invalid', 'fundador', 'compra', 'reembolsado', 'hotmart', 'qa-first-access-refunded', now() + interval '1 year');

select is((select count(*) from public.purchase_access_emails where order_id = 'qa-first-access'), 1::bigint, 'one delivery per order');
select is((select count(*) from public.purchase_access_emails where order_id = 'qa-ignored'), 0::bigint, 'only new Hotmart payments for main offers are queued');
select is(public.claim_purchase_access_email('hotmart', 'qa-first-access-refunded')->>'state', 'skip', 'a refunded order cannot send access');
select ok(not has_function_privilege('anon', 'public.claim_purchase_access_email(text,text)', 'execute'), 'anonymous users cannot claim a delivery');
select ok(not has_table_privilege('authenticated', 'public.purchase_access_emails', 'select'), 'authenticated users cannot read the queue');

set local role service_role;
select is(public.claim_purchase_access_email('hotmart', 'qa-first-access')->>'email', 'first-access@example.invalid', 'use the email from the saved entitlement');
select is(public.claim_purchase_access_email('hotmart', 'qa-first-access')->>'state', 'busy', 'concurrent retries wait for the active sender');
update public.purchase_access_emails set claimed_at = now() - interval '3 minutes' where provider = 'hotmart' and order_id = 'qa-first-access';
select is(public.claim_purchase_access_email('hotmart', 'qa-first-access')->>'state', 'claimed', 'recover a delivery after the lease expires');
update public.purchase_access_emails set sent_at = now() where provider = 'hotmart' and order_id = 'qa-first-access';
select is(public.claim_purchase_access_email('hotmart', 'qa-first-access')->>'state', 'skip', 'do not resend a delivered email');

select * from finish();
rollback;
