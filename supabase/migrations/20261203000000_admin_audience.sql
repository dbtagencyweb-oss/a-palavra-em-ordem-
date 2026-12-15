insert into public.admins (email)
values ('dbtagencyweb@gmail.com')
on conflict (email) do nothing;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    join public.admins a on a.email = lower(u.email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
      and lower(u.email) = lower(auth.jwt() ->> 'email')
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;

create function public.admin_audience(p_view text, p_query text default '', p_page integer default 0, p_days integer default 30)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  result jsonb;
  search text := lower(trim(coalesce(p_query, '')));
  window_days integer := least(90, greatest(7, coalesce(p_days, 30)));
  today date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not public.is_admin() then raise exception 'acesso restrito' using errcode = '42501'; end if;
  if p_view = 'users' then
    with matched as (
      select u.id, u.email, u.created_at, u.last_sign_in_at, u.email_confirmed_at is not null as confirmed
      from auth.users u
      where u.email is not null and (search = '' or strpos(lower(u.email), search) > 0)
    ), listed as (
      select * from matched order by created_at desc, id limit 25
      offset (25 * least(10000, greatest(0, coalesce(p_page, 0))))
    ), summary as (
      select l.email, l.created_at, l.last_sign_in_at, l.confirmed,
        (select count(*) from generate_series(1, 7) d(n)
         where nullif(p.data -> 'completedDays' ->> d.n::text, '') is not null) as map_days
      from listed l left join public.progress p on p.user_id = l.id
    )
    select jsonb_build_object(
      'total', (select count(*) from matched),
      'new_users', (select count(*) from matched where created_at > now() - make_interval(days => window_days)),
      'users', coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc, s.email) from summary s), '[]'::jsonb)
    ) into result;
  elsif p_view = 'retention' then
    with cohort as (
      select p.data -> 'completedDays' as days, (today - d.age) as started_day
      from public.progress p
      join generate_series(0, window_days - 1) d(age)
        on p.data -> 'completedDays' ->> '1' = (today - d.age)::text
    )
    select jsonb_build_object(
      'started', count(*),
      'finished', count(*) filter (where nullif(days ->> '7', '') is not null),
      'returned_next_day', count(*) filter (where started_day < today and exists (
        select 1 from generate_series(2, 7) d(n)
        where days ->> d.n::text = (started_day + 1)::text
      )),
      'eligible_next_day', count(*) filter (where started_day < today),
      'progress', coalesce((select jsonb_agg(
        (select count(*) from cohort c where nullif(c.days ->> d.n::text, '') is not null) order by d.n)
        from generate_series(1, 7) d(n)), '[]'::jsonb)
    ) into result from cohort;
  else
    raise exception 'consulta inválida' using errcode = '22023';
  end if;
  return result;
end;
$$;

revoke all on function public.admin_audience(text, text, integer, integer) from public, anon;
grant execute on function public.admin_audience(text, text, integer, integer) to authenticated;
