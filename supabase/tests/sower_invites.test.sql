begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(54);

-- ---------- People ----------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid', now(), '{"name":"marta souza"}'),
  ('a0000000-0000-4000-8000-000000000002', 'novo@example.invalid',      now(), '{"name":"Ana Lima"}'),
  ('a0000000-0000-4000-8000-000000000003', 'ja-pagou@example.invalid',  now(), '{}'),
  ('a0000000-0000-4000-8000-000000000004', 'outro@example.invalid',     now(), '{}'),
  ('a0000000-0000-4000-8000-000000000005', 'sem-confirmar@example.invalid', null, '{}'),
  ('a0000000-0000-4000-8000-000000000006', 'semeador2@example.invalid', now(), '{}');

create function pg_temp.act(p_role text, p_user text default null, p_email text default null) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when p_user is null then '{}' else json_build_object('sub', p_user, 'email', p_email)::text end, true);
  perform set_config('role', p_role, true);
end $$;
grant usage on schema extensions to anon, authenticated;
grant execute on function pg_temp.act(text, text, text) to anon, authenticated;

-- ---------- Buying ----------
insert into public.entitlements (user_id, email, product_code, origem, status, provider, order_id, expires_at, preco_fundador)
values ('a0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid', 'fundador', 'compra', 'ativo', 'hotmart', 'T-1', now() + interval '365 days', true);
select is((select count(*) from convites where semeador_id = 'a0000000-0000-4000-8000-000000000001'), 3::bigint, 'a Semeador purchase creates 3 invites');
select is((select count(*) from convites where status = 'disponivel' and codigo ~ '^[2-9a-hjkmnp-z]{8}$' and expira_convite_em = criado_em + interval '60 days'), 3::bigint, 'available for 60 days, with an 8-character code');

update public.entitlements set expires_at = now() + interval '700 days', status = 'ativo' where order_id = 'T-1';
insert into public.entitlements (user_id, email, product_code, origem, status, provider, order_id, preco_fundador)
values ('a0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid', 'vitalicio', 'compra', 'ativo', 'hotmart', 'T-2', true);
select is((select count(*) from convites where semeador_id = 'a0000000-0000-4000-8000-000000000001'), 3::bigint, 'renewal and lifetime upgrade add none');

insert into public.entitlements (user_id, email, product_code, origem, status, provider, order_id, preco_fundador) values
  ('a0000000-0000-4000-8000-000000000003', 'ja-pagou@example.invalid', 'anual', 'compra', 'ativo', 'hotmart', 'T-3', false);
select is((select count(*) from convites where semeador_id = 'a0000000-0000-4000-8000-000000000003'), 0::bigint, 'the regular annual plan gives no invites');

-- A purchase made before the account exists gets the invites at signup.
insert into public.entitlements (email, product_code, origem, status, provider, order_id, expires_at, preco_fundador)
values ('depois@example.invalid', 'fundador', 'compra', 'ativo', 'hotmart', 'T-4', now() + interval '365 days', true);
insert into auth.users (id, email, email_confirmed_at) values ('a0000000-0000-4000-8000-000000000007', 'depois@example.invalid', now());
select is((select count(*) from convites where semeador_id = 'a0000000-0000-4000-8000-000000000007'), 3::bigint, 'invites appear when the buyer creates the account');

-- Fixed codes for the test.
with n as (select id, row_number() over (order by id) as k from convites where semeador_id = 'a0000000-0000-4000-8000-000000000001')
update convites c set codigo = 'marta00' || n.k from n where n.id = c.id;
with n as (select id, row_number() over (order by id) as k from convites where semeador_id = 'a0000000-0000-4000-8000-000000000007')
update convites c set codigo = 'depoi00' || n.k from n where n.id = c.id;

-- ---------- The link, before the login ----------
select pg_temp.act('anon');
select is(invite_preview('marta001'), '{"tipo":"semeador","nome":"Marta","estado":"valido"}'::jsonb, 'the link shows only the first name');
select is(invite_preview('MARTA001') ->> 'estado', 'valido', 'the code ignores upper and lower case');
select is(invite_preview('depoi001'), '{"tipo":"semeador","nome":null,"estado":"valido"}'::jsonb, 'without a name, the e-mail is never shown');
select is(invite_preview('naoexist') ->> 'estado', 'inexistente', 'unknown code');
select throws_ok('select * from public.convites', '42501', null, 'anonymous people cannot read the table');
select throws_ok('select public.accept_sower_invite(''marta001'')', '42501', null, 'nor accept');
select throws_ok('select public.my_sower_invites()', '42501', null, 'nor list');

-- ---------- The Semeador ----------
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid');
select is(jsonb_array_length(my_sower_invites()), 3, 'the Semeador lists 3 invites');
select is((select count(*) from convites), 3::bigint, 'and reads only their own rows');
select throws_ok('select email_convidado from public.convites', '42501', null, 'the guest e-mail is not readable');
select throws_ok('select convidado_id from public.convites', '42501', null, 'nor the guest account');
select throws_ok('update public.convites set status = ''aceito''', '42501', null, 'nobody changes the table directly');
select throws_ok('select public.ensure_sower_invites(auth.uid())', '42501', null, 'internal functions are closed');
select lives_ok($$select send_sower_invite((select id from convites where codigo = 'marta001'))$$, 'send by link');
select lives_ok($$select send_sower_invite((select id from convites where codigo = 'marta002'), ' Outro@Example.invalid ')$$, 'send by e-mail');
select throws_ok($$select send_sower_invite((select id from convites where codigo = 'marta002'), 'terceiro@example.invalid')$$, 'P0001', null, 'one e-mail address per invite');
select throws_ok($$select send_sower_invite((select id from convites where codigo = 'marta003'), 'errado')$$, 'P0001', null, 'invalid e-mail');
select is((select count(*) from jsonb_array_elements(my_sower_invites()) i where i ->> 'status' = 'enviado'), 2::bigint, 'both show as sent');
select is(accept_sower_invite('marta003') ->> 'motivo', 'proprio', 'a Semeador cannot accept their own');

-- ---------- Accepting ----------
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000005', 'sem-confirmar@example.invalid');
select throws_ok('select public.accept_sower_invite(''marta001'')', 'P0001', null, 'the e-mail has to be confirmed');

select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000003', 'ja-pagou@example.invalid');
select is(accept_sower_invite('marta001') ->> 'motivo', 'ja_teve', 'refused: already had paid access');

select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000002', 'novo@example.invalid');
select is(can_access('trilha-jesus-em-ordem'), false, 'before: free plan');
select is((accept_sower_invite('marta001') ->> 'ok')::boolean, true, 'a new e-mail accepts');
select is((accept_sower_invite('marta001') ->> 'acesso_ate')::timestamptz, now() + interval '30 days', 'opening the link again changes nothing');
select is((select count(*) from my_entitlements() where product_code = 'convidado' and origem = 'convite_semeador' and expires_at = now() + interval '30 days'), 1::bigint, '30 days of access');
select ok(can_access('trilha-jesus-em-ordem') and can_access('biblia-em-ordem') and can_access('mapa-exploracao') and can_access('estudo-romanos') and can_access('guia-atlas') and can_access('modo-audio-completo'), 'the whole journey is open');
select ok(not can_access('louvores') and not can_access('acesso-antecipado') and not can_access('download-mapa-impresso'), 'the exclusives are not');
select is((select count(*) from convites), 1::bigint, 'the guest reads only the invite they accepted');
select is(my_gift() ->> 'nome', 'Marta', 'the guest knows who gave it');
select is(accept_sower_invite('depoi001') ->> 'motivo', 'ja_teve', 'refused: already had a gift (they do not add up)');
select is(jsonb_array_length(my_sower_invites()), 0, 'a guest has no invites to give');

select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000004', 'outro@example.invalid');
select is(accept_sower_invite('marta001') ->> 'motivo', 'usado', 'refused: used by someone else');

-- ---------- What the Semeador sees of the guest ----------
reset role;
insert into public.progress (user_id, data) values ('a0000000-0000-4000-8000-000000000002',
  json_build_object('lastStreakDate', to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), 'streak', 4)::jsonb);
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid');
select is((select (i - '{id,criado_em,enviado_em,aceito_em,expira_convite_em,acesso_ate}'::text[]) from jsonb_array_elements(my_sower_invites()) i where i ->> 'codigo' = 'marta001'),
  '{"codigo":"marta001","status":"aceito","email_enviado":null,"convidado_nome":"Ana","lampada_hoje":true}'::jsonb, 'only the first name and whether the lamp is lit');
select is((select count(*) from public.progress), 0::bigint, 'never the progress');

-- ---------- Time passes ----------
reset role;
update public.progress set data = jsonb_set(data, '{lastStreakDate}', '"2020-01-01"');
update convites set expira_convite_em = now() - interval '1 second' where codigo = 'marta003';
update public.entitlements set expires_at = now() - interval '1 second' where product_code = 'convidado';
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000004', 'outro@example.invalid');
select is(accept_sower_invite('marta003') ->> 'motivo', 'expirado', 'refused: 60 days have passed');
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000001', 'semeadora@example.invalid');
select is((select i ->> 'status' from jsonb_array_elements(my_sower_invites()) i where i ->> 'codigo' = 'marta003'), 'expirado', 'shown as expired, not replaced');
select is((select i ->> 'lampada_hoje' from jsonb_array_elements(my_sower_invites()) i where i ->> 'codigo' = 'marta001'), 'false', 'lamp out today');
select is(jsonb_array_length(my_sower_invites()), 3, 'still 3 invites');
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000002', 'novo@example.invalid');
select ok(not can_access('trilha-jesus-em-ordem') and can_access('trilha-mapa-7-dias'), 'after 30 days: back to the free plan');
select is((select count(*) from public.progress), 1::bigint, 'the progress stays');
select is((accept_sower_invite('marta001') ->> 'ok')::boolean and not can_access('trilha-jesus-em-ordem'), true, 'the gift does not renew');

-- ---------- The guest stays; the Semeador asks for a refund ----------
reset role;
insert into public.entitlements (user_id, email, product_code, origem, status, provider, order_id, expires_at, preco_fundador)
values ('a0000000-0000-4000-8000-000000000002', 'novo@example.invalid', 'fundador', 'compra', 'ativo', 'hotmart', 'T-5', now() + interval '365 days', true);
select is((select count(*) from public.events where name = 'ConvidadoComprou' and props ->> 'semeador_id' = 'a0000000-0000-4000-8000-000000000001'), 1::bigint, 'the purchase is linked to who invited');
select is((select count(*) from convites where semeador_id = 'a0000000-0000-4000-8000-000000000002'), 3::bigint, 'the former guest now has 3 invites');
select is((select json_object_agg(name, n)::jsonb from (select name, count(*) as n from public.events where anon_id = 'servidor' group by name) s),
  '{"ConviteEnviado":2,"ConviteAceito":1,"ConviteExpirou":1,"ConvidadoComprou":1}'::jsonb, 'one event for each fact');
update public.entitlements set status = 'reembolsado' where order_id in ('T-1', 'T-2');
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000004', 'outro@example.invalid');
select is(accept_sower_invite('marta002') ->> 'motivo', 'inativo', 'invites of a refunded purchase do not work');

-- ---------- Early access ----------
reset role;
insert into public.premium_lessons (trilha, dia, data, liberacao) values
  ('trilha-jesus-em-ordem', 901, '{}', null),
  ('trilha-jesus-em-ordem', 902, '{}', (now() at time zone 'America/Sao_Paulo')::date + 7),
  ('trilha-jesus-em-ordem', 903, '{}', (now() at time zone 'America/Sao_Paulo')::date + 8);
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000002', 'novo@example.invalid');
select is((select array_agg(dia order by dia) from premium_lessons where dia > 900), array[901, 902], 'a Semeador reads 7 days earlier');
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000003', 'ja-pagou@example.invalid');
select is((select array_agg(dia order by dia) from premium_lessons where dia > 900), array[901], 'everyone else on the date');

-- ---------- Admin ----------
select throws_ok('select public.admin_sower_invites(now() - interval ''1 day'', now() + interval ''1 day'')', '42501', null, 'only admins read the numbers');
reset role;
insert into public.admins (email) values ('outro@example.invalid');
select pg_temp.act('authenticated', 'a0000000-0000-4000-8000-000000000004', 'outro@example.invalid');
select is(admin_sower_invites(now() - interval '1 day', now() + interval '1 day'),
  '{"criados":9,"enviados":2,"aceitos":1,"expirados":1,"compraram":1}'::jsonb, 'created, sent, accepted, expired, bought');

select * from finish();
rollback;
