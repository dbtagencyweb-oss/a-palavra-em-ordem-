begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(21);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('b0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid', now(), '{"name":"marta souza"}'),
  ('b0000000-0000-4000-8000-000000000002', 'ana@example.invalid',       now(), '{"name":"Ana Lima"}'),
  ('b0000000-0000-4000-8000-000000000003', 'bia@example.invalid',       now(), '{}');
insert into public.entitlements (user_id, email, product_code, origem, status, provider, order_id, expires_at, preco_fundador)
values ('b0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid', 'fundador', 'compra', 'ativo', 'hotmart', 'E-1', now() + interval '365 days', true);
with n as (select id, row_number() over (order by id) as k from convites)
update convites c set codigo = 'email00' || n.k from n where n.id = c.id;

create function pg_temp.due(p_family boolean default false) returns text language sql as $$
  select coalesce(string_agg(tipo || '>' || email, ',' order by tipo, email), '') from public.sower_emails_due(p_family) $$;
create function pg_temp.sent(p_tipo text) returns void language sql as $$
  insert into public.convite_avisos (convite_id, tipo) select convite_id, tipo from public.sower_emails_due(true) where tipo = p_tipo $$;

-- ---------- The invitation ----------
select is(pg_temp.due(), '', 'a link that was only copied sends no e-mail');
update convites set status = 'enviado', enviado_em = now(), email_convidado = 'ana@example.invalid' where codigo = 'email001';
select is(pg_temp.due(), 'convite>ana@example.invalid', 'the invitation goes to the address typed');
select is((select outro_nome from sower_emails_due()), 'Marta', 'with the first name of who invites');
select pg_temp.sent('convite');
select is(pg_temp.due(), '', 'and goes out once');
update entitlements set status = 'reembolsado' where order_id = 'E-1';
delete from convite_avisos;
select is(pg_temp.due(), '', 'a refunded Semeador sends no invitation');
update entitlements set status = 'ativo' where order_id = 'E-1';

-- ---------- The guest ----------
update convites set status = 'aceito', convidado_id = 'b0000000-0000-4000-8000-000000000002', aceito_em = now(), acesso_ate = now() + interval '30 days' where codigo = 'email001';
insert into entitlements (user_id, email, product_code, origem, status, provider, order_id, expires_at)
values ('b0000000-0000-4000-8000-000000000002', 'ana@example.invalid', 'convidado', 'convite_semeador', 'ativo', 'manual', 'convite:1', now() + interval '30 days');
select is(pg_temp.due(true), 'boas_vindas>ana@example.invalid', 'accepting sends the welcome, and no more invitation');
select is((select nome || '/' || outro_nome from sower_emails_due()), 'Ana/Marta', 'with both first names');
select pg_temp.sent('boas_vindas');
select is(pg_temp.due(true), '', 'once');
update convites set aceito_em = now() - interval '24 days', acesso_ate = now() + interval '6 days' where codigo = 'email001';
select is(pg_temp.due(true), '', 'nothing with 6 days left');
delete from convite_avisos where tipo = 'boas_vindas';
select is(pg_temp.due(true), '', 'a late welcome is not sent');
update convites set aceito_em = now() - interval '25 days', acesso_ate = now() + interval '5 days' where codigo = 'email001';
select is(pg_temp.due(true), 'dia25>ana@example.invalid', 'day 25: five days left');
select pg_temp.sent('dia25');
select is(pg_temp.due(true), '', 'once');
update convites set aceito_em = now() - interval '30 days', acesso_ate = now() where codigo = 'email001';
select is(pg_temp.due(), 'dia30>ana@example.invalid', 'day 30: it ended');
select is(pg_temp.due(true), 'dia30>ana@example.invalid,semeador_fim>semeadora@example.invalid', 'and the Semeador is told, when the Acesso Família is on sale');
insert into entitlements (user_id, email, product_code, origem, status, provider, order_id)
values ('b0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid', 'familia', 'compra', 'ativo', 'hotmart', 'E-2');
select is(pg_temp.due(true), 'dia30>ana@example.invalid', 'a Semeador who already has the Acesso Família gets no suggestion');
delete from entitlements where order_id = 'E-2';

-- ---------- The guest who stays ----------
insert into entitlements (user_id, email, product_code, origem, status, provider, order_id, expires_at, preco_fundador)
values ('b0000000-0000-4000-8000-000000000002', 'ana@example.invalid', 'anual', 'compra', 'ativo', 'hotmart', 'E-3', now() + interval '365 days', false);
select is(pg_temp.due(true), '', 'whoever bought a plan gets nothing more, nor does the Semeador');

update convites set status = 'aceito', convidado_id = 'b0000000-0000-4000-8000-000000000003', email_convidado = 'bia@example.invalid',
  aceito_em = now() - interval '40 days', acesso_ate = now() - interval '10 days' where codigo = 'email002';
select is(pg_temp.due(true), '', 'a gift that ended long ago sends nothing');
update convites set acesso_ate = now() - interval '1 day' where codigo = 'email002';
select is((select nome from sower_emails_due() where tipo = 'dia30'), null, 'without a name, the e-mail address is never used as one');
delete from auth.users where id = 'b0000000-0000-4000-8000-000000000003';
select is(pg_temp.due(true), '', 'nothing after the account is closed');

-- ---------- Only the server ----------
select ok(not has_function_privilege('authenticated', 'public.sower_emails_due(boolean)', 'execute') and not has_function_privilege('anon', 'public.sower_emails_due(boolean)', 'execute'), 'people cannot list the e-mails');
select ok(not has_table_privilege('authenticated', 'public.convite_avisos', 'select') and has_function_privilege('service_role', 'public.sower_emails_due(boolean)', 'execute'), 'only the server reads the queue');

select * from finish();
rollback;