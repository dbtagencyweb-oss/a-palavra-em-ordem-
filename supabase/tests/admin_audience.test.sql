begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-0000000000c1', 'owner-audience@example.invalid', now()),
  ('00000000-0000-0000-0000-0000000000c2', 'student-audience@example.invalid', now());
insert into public.admins (email) values ('owner-audience@example.invalid');
insert into public.progress (user_id, data) values (
  '00000000-0000-0000-0000-0000000000c2',
  jsonb_build_object('completedDays', jsonb_build_object(
    '1', ((now() at time zone 'America/Sao_Paulo')::date - 1)::text,
    '2', (now() at time zone 'America/Sao_Paulo')::date::text
  ), 'verseMarks', jsonb_build_object('private', 'secret verse note'))
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","email":"student-audience@example.invalid","role":"authenticated"}';
select throws_ok($$select public.admin_audience('users')$$, '42501', 'acesso restrito', 'student cannot list users');
select throws_ok($$select public.admin_audience('retention')$$, '42501', 'acesso restrito', 'student cannot see retention');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c2","email":"owner-audience@example.invalid","role":"authenticated"}';
select is(public.is_admin(), false, 'email claim alone does not grant admin access');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","email":"owner-audience@example.invalid","role":"authenticated"}';
select is((public.admin_audience('users', 'student-audience')->'users'->0->>'map_days')::integer, 2, 'admin sees aggregate user progress');
select ok(public.admin_audience('users', 'student-audience')::text not like '%secret verse note%', 'private annotations are omitted');
select ok((public.admin_audience('retention')->>'returned_next_day')::integer >= 1, 'second-day completion counts toward retention');

select * from finish();
rollback;
