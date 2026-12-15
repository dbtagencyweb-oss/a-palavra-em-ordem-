create table public.admin_access_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  entitlement_id uuid not null,
  action text not null check (action in ('grant', 'revoke')),
  created_at timestamptz not null default now()
);
alter table public.admin_access_audit enable row level security;

create function public.admin_commercial(p_section text, p_email text default null)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  result jsonb;
  address text := lower(trim(coalesce(p_email, '')));
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'acesso restrito' using errcode = '42501'; end if;
  if p_section = 'sales' then
    select coalesce(jsonb_agg(to_jsonb(s) order by s.updated_at desc), '[]'::jsonb) into result
    from (
      select e.id, e.email, e.product_code, e.status, e.provider, e.order_id, e.created_at, e.updated_at
      from public.entitlements e
      where e.origem = 'compra' and e.provider in ('hotmart', 'kiwify')
        and (address = '' or lower(e.email) = address)
      order by e.updated_at desc, e.id limit 100
    ) s;
    return result;
  elsif p_section = 'access' and address <> '' then
    select jsonb_build_object(
      'account', (select jsonb_build_object('email', u.email, 'confirmed', u.email_confirmed_at is not null, 'created_at', u.created_at)
                  from auth.users u where lower(u.email) = address limit 1),
      'products', (select coalesce(jsonb_agg(jsonb_build_object('code', p.code, 'name', p.nome) order by p.nome), '[]'::jsonb)
                   from public.products p where p.code <> 'free'),
      'entries', (select coalesce(jsonb_agg(to_jsonb(s) order by s.updated_at desc), '[]'::jsonb) from (
        select e.id, e.product_code, e.status, e.provider, e.origem, e.order_id, e.expires_at, e.updated_at
        from public.entitlements e where lower(e.email) = address
        order by e.updated_at desc, e.id limit 100
      ) s)
    ) into result;
    return result;
  end if;
  raise exception 'consulta inválida' using errcode = '22023';
end;
$$;

create function public.admin_manage_courtesy(p_action text, p_email text, p_product text, p_days integer, p_id uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  address text := lower(trim(coalesce(p_email, '')));
  account_id uuid;
  entry_id uuid;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'acesso restrito' using errcode = '42501'; end if;
  if p_action = 'grant' then
    if p_days is null or p_days not between 1 and 365 or p_product = 'free'
       or not exists (select 1 from public.products where code = p_product) then
      raise exception 'produto ou duração inválidos' using errcode = '22023';
    end if;
    select u.id into account_id from auth.users u
    where lower(u.email) = address and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now());
    if account_id is null then raise exception 'conta confirmada não encontrada'; end if;
    insert into public.entitlements
      (user_id, email, product_code, origem, status, expires_at, provider, order_id, preco_fundador)
    values (account_id, address, p_product, 'cortesia', 'ativo', now() + make_interval(days => p_days),
            'manual', 'admin:' || account_id::text, p_product = 'fundador')
    on conflict (provider, order_id, product_code) do update
      set status = 'ativo', email = excluded.email, user_id = excluded.user_id,
          starts_at = now(), updated_at = now(), expires_at = excluded.expires_at,
          preco_fundador = excluded.preco_fundador
      where entitlements.origem = 'cortesia'
    returning id into entry_id;
  elsif p_action = 'revoke' then
    update public.entitlements set status = 'expirado', expires_at = now(), updated_at = now()
    where id = p_id and provider = 'manual' and origem = 'cortesia' and lower(email) = address and status = 'ativo'
    returning id into entry_id;
  end if;
  if entry_id is null then raise exception 'cortesia não encontrada ou operação inválida'; end if;
  insert into public.admin_access_audit (actor_id, entitlement_id, action) values (auth.uid(), entry_id, p_action);
  return entry_id;
end;
$$;

revoke all on function public.admin_commercial(text, text) from public, anon;
grant execute on function public.admin_commercial(text, text) to authenticated;
revoke all on function public.admin_manage_courtesy(text, text, text, integer, uuid) from public, anon;
grant execute on function public.admin_manage_courtesy(text, text, text, integer, uuid) to authenticated;
