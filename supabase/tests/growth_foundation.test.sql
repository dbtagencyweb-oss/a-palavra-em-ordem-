begin;
create extension if not exists pgtap with schema extensions;
set local search_path=public,extensions;
select plan(12);

insert into auth.users(id,email,email_confirmed_at,created_at)
values ('31000000-0000-4000-8000-000000000001','qa-growth-admin@example.invalid',now(),now());
insert into public.admins(email) values ('qa-growth-admin@example.invalid');
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","email":"qa-growth-admin@example.invalid"}',true);

select ok(not has_function_privilege('anon','public.admin_growth_report(date,date,text,integer,jsonb)','execute'),'anonymous cannot call the report');
select ok(not has_table_privilege('authenticated','public.growth_media_costs','select'),'costs require the admin RPC');

set local role authenticated;
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000099',true);
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000099","email":"qa-growth-ordinary@example.invalid"}',true);
do $$ begin
  perform public.admin_growth_report(current_date,current_date,'last');
  raise exception 'ordinary account unexpectedly read the report';
exception when insufficient_privilege then null; end $$;
do $$ begin
  insert into public.events(name,anon_id,props) values('growth_checkout_clicked','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','{}');
  raise exception 'direct growth write bypassed validation';
exception when insufficient_privilege then null; end $$;
reset role;
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","email":"qa-growth-admin@example.invalid"}',true);
select public.growth_capture('landing_view','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  '{"utm_source":"meta","utm_campaign":"fundador","utm_medium":"paid_social","email":"x","utm_term":"private@example.invalid"}',null);
select public.growth_capture('checkout_clicked','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','{}','g1111111111111111111111111111');
select public.growth_capture('checkout_clicked','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','{}','g1111111111111111111111111111');
select is((select count(*) from public.events where props->>'checkout'='g1111111111111111111111111111'),1::bigint,'checkout capture deduplicates');
select ok((select not (props ? 'email' or props ? 'utm_term') from public.events
  where anon_id='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' and name='growth_landing_view'),'ingestion discards personal and unknown fields');

insert into public.events (name,anon_id,props,created_at) values
 ('growth_touch','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','{"utm_source":"youtube","utm_campaign":"anterior"}',now()-interval '1 day'),
 ('growth_touch','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','{"partner_code":"p01"}',now()-interval '2 hours'),
 ('growth_touch','cccccccccccccccccccccccccccccccc','{"utm_source":"expirado"}',now()-interval '32 days'),
 ('growth_checkout_clicked','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','{"checkout":"g2222222222222222222222222222"}',now()),
 ('growth_checkout_clicked','cccccccccccccccccccccccccccccccc','{"checkout":"g3333333333333333333333333333"}',now()-interval '1 hour');

insert into auth.users(id,email,email_confirmed_at,created_at)
values ('31000000-0000-4000-8000-000000000002','qa-growth-signup@example.invalid',now(),now());
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000002","email":"qa-growth-signup@example.invalid"}',true);
select public.growth_capture('signup_completed','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','{}',null);
select set_config('request.jwt.claim.sub','31000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"31000000-0000-4000-8000-000000000001","email":"qa-growth-admin@example.invalid"}',true);

insert into public.payment_webhook_events(provider,order_id,product_code,effect,occurred_at,amount,currency,checkout_source) values
 ('hotmart','growth-paid','fundador','paid',now(),97,'BRL','g1111111111111111111111111111'),
 ('hotmart','growth-partner','fundador','paid',now(),97,'BRL','g2222222222222222222222222222'),
 ('hotmart','growth-expired','fundador','paid',now(),97,'BRL','g3333333333333333333333333333'),
 ('hotmart','growth-no-origin','fundador','paid',now(),97,'BRL',null),
 ('hotmart','growth-invalid-code','fundador','paid',now(),97,'BRL','codigo-invalido'),
 ('hotmart','growth-reused-code','fundador','paid',now()+interval '1 second',97,'BRL','g1111111111111111111111111111'),
 ('hotmart','growth-paid','fundador','refunded',now(),null,null,null),
 ('hotmart','growth-paid','fundador','chargeback',now()+interval '1 second',null,null,null);

insert into public.entitlements(email,product_code,origem,status,provider,order_id) values
 ('qa-growth-buyer@example.invalid','fundador','compra','reembolsado','hotmart','growth-paid');
select is(public.admin_growth_save_costs(jsonb_build_array(jsonb_build_object('day',(now() at time zone 'America/Sao_Paulo')::date,
  'channel','meta','campaign','fundador','amount',30)),false),1,'admin saves media spend');

create temporary table qa_growth as
select public.admin_growth_report(d,d,'first') as first_touch, public.admin_growth_report(d,d,'last') as last_touch
from (select (now() at time zone 'America/Sao_Paulo')::date d) args;
select ok(exists(select 1 from qa_growth,jsonb_array_elements(first_touch->'facts') f
  where f->>'kind'='purchase' and f->>'channel'='youtube'),'first touch selects the earlier campaign');
select ok(exists(select 1 from qa_growth,jsonb_array_elements(last_touch->'facts') f
  where f->>'kind'='purchase' and f->>'channel'='parceiro' and f->>'partner'='p01' and f->>'after_signup'='true'),'partner sale after signup is linked through the checkout code');
select is((select sum((f->>'quantity')::integer)::integer from qa_growth,jsonb_array_elements(last_touch->'facts') f
  where f->>'kind'='purchase' and f->>'channel'='nao_atribuido'),4,'expired, invalid, reused and absent codes remain unknown');
select is((select (f->>'quantity')::integer from qa_growth,jsonb_array_elements(last_touch->'facts') f
  where f->>'kind'='purchase' and f->>'channel'='meta'),1,'a copied checkout code cannot attribute a second sale');
select is((select (f->>'quantity')::integer from qa_growth,jsonb_array_elements(last_touch->'facts') f
  where f->>'kind'='growth_signup_completed'),1,'only the confirmed signup is counted');
select is((select sum((f->>'quantity')::integer)::integer from qa_growth,jsonb_array_elements(last_touch->'facts') f
  where f->>'kind' in ('refunded','chargeback')),1,'refund and chargeback for the same order count once');
select ok((select last_touch::text not like '%@example.invalid%' and exists(select 1 from jsonb_array_elements(last_touch->'buyers') b
  where b->>'channel' is null and b->>'day' is null and b->>'quantity'='1') from qa_growth),'paid buyer totals are aggregated without email');

select * from finish();
rollback;
