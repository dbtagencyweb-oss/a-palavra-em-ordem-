-- Semeadores: each Founder-seat buyer gets 3 invites, and each one gives a new person 30 days of the
-- whole journey (product "convidado"). Internal codes keep the word "fundador"; people read "Semeador".
-- Same rules, in TypeScript, in supabase/functions/_shared/logic-invites.ts.

-- ---------- Products ----------
update public.products set nome = 'Acesso Semeador' where code = 'fundador';
update public.products set nome = 'Semeador Vitalício' where code = 'vitalicio';
insert into public.products (code, nome, tipo, preco_referencia)
values ('convidado', 'Presente de 30 dias', 'convite', 0)
on conflict (code) do nothing;

alter table public.entitlements drop constraint if exists entitlements_origem_check;
alter table public.entitlements add constraint entitlements_origem_check
  check (origem in ('compra', 'convite_familia', 'igreja', 'cortesia', 'convite_semeador'));

-- ---------- Invites ----------
create table public.convites (
  id                uuid primary key default gen_random_uuid(),
  semeador_id       uuid not null references auth.users (id) on delete cascade,
  codigo            text not null unique check (codigo ~ '^[a-z0-9]{8}$'),
  email_convidado   text check (email_convidado = lower(email_convidado)),  -- who it was e-mailed to; then who accepted
  convidado_id      uuid references auth.users (id) on delete set null,
  status            text not null default 'disponivel' check (status in ('disponivel', 'enviado', 'aceito', 'expirado')),
  criado_em         timestamptz not null default now(),
  enviado_em        timestamptz,
  aceito_em         timestamptz,
  expira_convite_em timestamptz not null default now() + interval '60 days',
  acesso_ate        timestamptz,
  comprou_em        timestamptz                                             -- first paid plan after the gift
);
create index convites_semeador on public.convites (semeador_id);
-- One gift per person, ever (also protects against two invites accepted at the same moment).
create unique index convites_um_por_conta on public.convites (convidado_id) where convidado_id is not null;
create unique index convites_um_por_email on public.convites (email_convidado) where status = 'aceito';

alter table public.convites enable row level security;
create policy "convites: semeador or guest reads" on public.convites
  for select to authenticated using (semeador_id = auth.uid() or convidado_id = auth.uid());
-- Changes only through the functions below. The guest's e-mail and account are never readable from the app.
revoke all on public.convites from anon, authenticated;
grant select (id, semeador_id, codigo, status, criado_em, enviado_em, aceito_em, expira_convite_em, acesso_ate)
  on public.convites to authenticated;
grant all on public.convites to service_role;

-- ---------- Helpers (server only) ----------
-- The first name the person gave. Null when there is none: the e-mail is never used as a name.
create function public.given_first_name(p_user uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select nullif(initcap(split_part(trim(coalesce(nullif(trim(u.raw_user_meta_data ->> 'name'), ''), u.raw_user_meta_data ->> 'full_name', '')), ' ', 1)), '')
    from auth.users u where u.id = p_user;
$$;

-- 8 characters without look-alikes (no 0/o, 1/l/i).
create function public.new_invite_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := '23456789abcdefghjkmnpqrstuvwxyz';
  bytes bytea := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
  code text := '';
  b integer;
begin
  for k in 0..31 loop
    -- Bytes 6 and 8 of a v4 uuid carry fixed bits; 248 = 8 x 31 keeps every letter equally likely.
    continue when k % 16 in (6, 8);
    b := get_byte(bytes, k);
    continue when b >= 248;
    code := code || substr(alphabet, (b % 31) + 1, 1);
    exit when length(code) = 8;
  end loop;
  return case when length(code) = 8 then code else public.new_invite_code() end;
end;
$$;

-- Events written by the server, so the Semeador's id stays in our own table (never in the pixel).
create function public.log_invite_event(p_name text, p_invite public.convites, p_user uuid default null)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.events (user_id, anon_id, name, props)
  values (p_user, 'servidor', p_name, jsonb_build_object('convite_id', p_invite.id, 'semeador_id', p_invite.semeador_id));
$$;

-- Holds a live Founder seat that was bought (family, courtesy and church access give no invites).
create function public.sower_live(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.entitlements e
     where e.user_id = p_user and e.origem = 'compra' and e.product_code in ('fundador', 'vitalicio')
       and e.preco_fundador and e.status = 'ativo' and (e.expires_at is null or e.expires_at > now()));
$$;

-- The 3 invites, once per person: renewals, upgrades and repeated webhooks never add more.
create function public.ensure_sower_invites(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_user is null or not public.sower_live(p_user) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('convites:' || p_user::text, 0));
  if exists (select 1 from public.convites where semeador_id = p_user) then return; end if;
  insert into public.convites (semeador_id, codigo)
  select p_user, public.new_invite_code() from generate_series(1, 3);
end;
$$;

-- ---------- Purchases: new Semeador, or a guest who decided to stay ----------
create function public.sync_sower_invites()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.convites;
begin
  if new.origem <> 'compra' or new.status <> 'ativo' then return new; end if;
  perform public.ensure_sower_invites(new.user_id);
  if new.product_code in ('fundador', 'anual', 'vitalicio', 'mensal') then
    update public.convites c set comprou_em = now()
     where c.status = 'aceito' and c.comprou_em is null
       and (c.convidado_id = new.user_id or c.email_convidado = lower(new.email))
    returning * into inv;
    if found then perform public.log_invite_event('ConvidadoComprou', inv, new.user_id); end if;
  end if;
  return new;
exception when others then
  -- A paid purchase is never refused because of an invite; my_sower_invites() tries again later.
  raise warning 'convites: %', sqlerrm;
  return new;
end;
$$;

create trigger on_entitlement_sync_sower_invites
  after insert or update of status, user_id, preco_fundador, product_code on public.entitlements
  for each row execute function public.sync_sower_invites();

-- Who is already a Semeador gets the invites now (the 60 days count from today).
select public.ensure_sower_invites(u) from (
  select distinct e.user_id as u from public.entitlements e
   where e.user_id is not null and e.origem = 'compra' and e.preco_fundador and e.status = 'ativo') s;

-- ---------- Expiry: not accepted in 60 days, counts as used ----------
create function public.expire_sower_invites(p_user uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.convites;
  n integer := 0;
begin
  for inv in
    update public.convites set status = 'expirado'
     where status in ('disponivel', 'enviado') and expira_convite_em <= now()
       and (p_user is null or semeador_id = p_user)
    returning *
  loop
    perform public.log_invite_event('ConviteExpirou', inv);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- Semeador: list and send ----------
-- About who accepted: only the first name and whether the lamp is lit today. Never the progress.
create function public.my_sower_invites()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return '[]'::jsonb; end if;
  perform public.ensure_sower_invites(me);
  perform public.expire_sower_invites(me);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', c.id, 'codigo', c.codigo, 'status', c.status,
             'criado_em', c.criado_em, 'enviado_em', c.enviado_em, 'aceito_em', c.aceito_em,
             'expira_convite_em', c.expira_convite_em, 'acesso_ate', c.acesso_ate,
             'email_enviado', case when c.status = 'enviado' then c.email_convidado end,
             'convidado_nome', case when c.status = 'aceito' then public.given_first_name(c.convidado_id) end,
             'lampada_hoje', case when c.status = 'aceito' then
                coalesce(p.data ->> 'lastStreakDate' = to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), false) end)
           order by c.criado_em, c.id)
      from public.convites c left join public.progress p on p.user_id = c.convidado_id
     where c.semeador_id = me), '[]'::jsonb);
end;
$$;

-- Marks the invite as sent (link copied, WhatsApp) or queues its e-mail (one address per invite).
create function public.send_sower_invite(p_id uuid, p_email text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  address text := nullif(lower(trim(coalesce(p_email, ''))), '');
  inv public.convites;
begin
  if me is null then raise exception 'sem login'; end if;
  select * into inv from public.convites where id = p_id and semeador_id = me for update;
  if not found then raise exception 'convite não encontrado'; end if;
  if inv.status not in ('disponivel', 'enviado') or inv.expira_convite_em <= now() then raise exception 'este convite não está mais disponível'; end if;
  if not public.sower_live(me) then raise exception 'seu Acesso Semeador não está ativo'; end if;
  if address is not null then
    if length(address) > 254 or address !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'confira o e-mail'; end if;
    if inv.email_convidado is not null and inv.email_convidado <> address then raise exception 'este convite já foi enviado por e-mail'; end if;
  end if;
  update public.convites
     set status = 'enviado', enviado_em = coalesce(enviado_em, now()), email_convidado = coalesce(address, email_convidado)
   where id = inv.id;
  if inv.status = 'disponivel' then perform public.log_invite_event('ConviteEnviado', inv, me); end if;
end;
$$;

-- ---------- Guest: open the link, accept ----------
-- What /convite/<code> shows before the login. Family invites share the same address.
create function public.invite_preview(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  inv public.convites;
  fam public.family_invites;
begin
  select * into inv from public.convites where codigo = lower(trim(p_code));
  if found then
    return jsonb_build_object('tipo', 'semeador', 'nome', public.given_first_name(inv.semeador_id), 'estado',
      case when inv.status = 'aceito' and inv.convidado_id = auth.uid() then 'meu'
           when inv.status = 'aceito' then 'usado'
           when inv.status = 'expirado' or inv.expira_convite_em <= now() then 'expirado'
           when not public.sower_live(inv.semeador_id) then 'inativo'
           else 'valido' end);
  end if;
  select * into fam from public.family_invites where codigo = trim(p_code);
  if found then return jsonb_build_object('tipo', 'familia', 'nome', public.given_first_name(fam.owner_id), 'estado', 'valido'); end if;
  return jsonb_build_object('tipo', 'semeador', 'nome', null, 'estado', 'inexistente');
end;
$$;

-- Accepts the gift. Returns {ok, motivo?, nome, acesso_ate?}; a refusal is an answer, not an error.
create function public.accept_sower_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  address text;
  inv public.convites;
  giver text;
  ends timestamptz := now() + interval '30 days';
begin
  if me is null then raise exception 'sem login'; end if;
  select lower(u.email) into address from auth.users u where u.id = me and u.email_confirmed_at is not null;
  if address is null then raise exception 'confirme seu e-mail para aceitar o convite'; end if;

  select * into inv from public.convites where codigo = lower(trim(p_code)) for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'inexistente'); end if;
  giver := public.given_first_name(inv.semeador_id);
  if inv.status = 'aceito' then
    if inv.convidado_id = me then return jsonb_build_object('ok', true, 'nome', giver, 'acesso_ate', inv.acesso_ate); end if;
    return jsonb_build_object('ok', false, 'motivo', 'usado', 'nome', giver);
  end if;
  if inv.status = 'expirado' or inv.expira_convite_em <= now() then return jsonb_build_object('ok', false, 'motivo', 'expirado', 'nome', giver); end if;
  if inv.semeador_id = me then return jsonb_build_object('ok', false, 'motivo', 'proprio'); end if;
  if not public.sower_live(inv.semeador_id) then return jsonb_build_object('ok', false, 'motivo', 'inativo', 'nome', giver); end if;

  -- New people only: never had a paid level (bought, family, church, courtesy) nor another gift.
  perform pg_advisory_xact_lock(hashtextextended('convidado:' || address, 0));
  if exists (select 1 from public.entitlements e where (e.user_id = me or lower(e.email) = address) and e.product_code <> 'free')
     or exists (select 1 from public.convites c where c.status = 'aceito' and (c.convidado_id = me or c.email_convidado = address)) then
    return jsonb_build_object('ok', false, 'motivo', 'ja_teve', 'nome', giver);
  end if;

  update public.convites
     set status = 'aceito', convidado_id = me, email_convidado = address, aceito_em = now(), acesso_ate = ends,
         enviado_em = coalesce(enviado_em, now())
   where id = inv.id;
  insert into public.entitlements (user_id, email, product_code, origem, status, starts_at, expires_at, provider, order_id, grupo_id)
  values (me, address, 'convidado', 'convite_semeador', 'ativo', now(), ends, 'manual', 'convite:' || inv.id, inv.semeador_id);
  perform public.log_invite_event('ConviteAceito', inv, me);
  return jsonb_build_object('ok', true, 'nome', giver, 'acesso_ate', ends);
end;
$$;

-- The gift on the guest's Home: who gave it and until when.
create function public.my_gift()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('nome', public.given_first_name(c.semeador_id), 'acesso_ate', c.acesso_ate)
    from public.convites c where c.convidado_id = auth.uid() and c.status = 'aceito' limit 1;
$$;

-- ---------- Admin ----------
create function public.admin_sower_invites(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'acesso restrito' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'criados',    count(*) filter (where criado_em  >= p_from and criado_em  < p_to),
      'enviados',   count(*) filter (where enviado_em >= p_from and enviado_em < p_to),
      'aceitos',    count(*) filter (where aceito_em  >= p_from and aceito_em  < p_to),
      'expirados',  count(*) filter (where status = 'expirado' and expira_convite_em >= p_from and expira_convite_em < p_to),
      -- Of the people who accepted in the period, how many bought a plan later.
      'compraram',  count(*) filter (where aceito_em  >= p_from and aceito_em  < p_to and comprou_em is not null))
      from public.convites);
end;
$$;

-- ---------- Access ----------
-- The guest has the Premium level plus studies, Atlas and audio. Never the printable map (a file to
-- keep), the songs or the early access.
create or replace function public.can_access(content text)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select case
    when content = 'trilha-mapa-7-dias' then true
    when content in ('trilha-jesus-em-ordem', 'biblia-em-ordem', 'mapa-exploracao')
      then public.has_live_product(array['fundador', 'anual', 'vitalicio', 'mensal', 'igreja', 'igreja-100', 'convidado'])
    when content = 'download-mapa-impresso' then public.has_live_product(array['mapa-impresso']) or public.has_founder_expansions()
    when content = 'modo-audio-completo' then public.has_live_product(array['audio', 'convidado']) or public.has_founder_expansions()
    when content in ('louvores', 'acesso-antecipado') then public.has_founder_expansions()
    when content like 'estudo-%' or content like 'guia-%' then exists (
      select 1 from public.products p where p.code = content
        and (public.has_live_product(array[p.code, 'convidado']) or public.has_founder_expansions())
    )
    else false
  end;
$$;

create or replace function public.is_founder()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select public.has_live_product(array['fundador', 'anual', 'vitalicio', 'mensal', 'igreja', 'igreja-100', 'convidado']);
$$;

-- ---------- Songs: a private bucket, only for Semeadores ----------
insert into storage.buckets (id, name, public) values ('louvores', 'louvores', false)
on conflict (id) do update set public = false;
drop policy if exists "louvores: semeadores" on storage.objects;
create policy "louvores: semeadores" on storage.objects
  for select to authenticated using (bucket_id = 'louvores' and public.can_access('louvores'));

-- ---------- Early access: 7 days before everyone else ----------
alter table public.premium_lessons add column if not exists liberacao date;
alter policy "premium_lessons: read with access" on public.premium_lessons
  using (
    public.can_access(trilha)
    and (liberacao is null
         or liberacao <= (now() at time zone 'America/Sao_Paulo')::date
         or (liberacao - 7 <= (now() at time zone 'America/Sao_Paulo')::date and public.can_access('acesso-antecipado')))
  );

-- ---------- Who can call what ----------
revoke all on function public.given_first_name(uuid), public.new_invite_code(), public.log_invite_event(text, public.convites, uuid),
  public.sower_live(uuid), public.ensure_sower_invites(uuid), public.sync_sower_invites(), public.expire_sower_invites(uuid),
  public.my_sower_invites(), public.send_sower_invite(uuid, text), public.invite_preview(text),
  public.accept_sower_invite(text), public.my_gift(), public.admin_sower_invites(timestamptz, timestamptz)
  from public, anon, authenticated;
grant execute on function public.my_sower_invites(), public.send_sower_invite(uuid, text), public.accept_sower_invite(text),
  public.my_gift(), public.admin_sower_invites(timestamptz, timestamptz) to authenticated;
grant execute on function public.invite_preview(text) to anon, authenticated;
grant execute on function public.expire_sower_invites(uuid), public.given_first_name(uuid) to service_role;
