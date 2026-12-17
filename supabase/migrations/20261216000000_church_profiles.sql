-- "Minha igreja": the church profile and each person's tie to a church.
-- Same rules, in TypeScript, in supabase/functions/_shared/logic-church.ts.
--
-- Ties
--  - oficial: the person is in a live Licença Igreja group (a cell). The group's leader keeps the
--    church profile (contacts, meetings, events) and every member of the cell sees it.
--  - declarada: a Premium person said "I attend here" and filled the basics (no events).
--  - sem_igreja: a Christian without a local church right now.
--
-- Privacy: nobody reads these tables directly. my_church() returns only the person's own church,
-- and no list of who attends it.

create table public.churches (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null check (char_length(nome) between 3 and 80),
  endereco    text not null default '' check (char_length(endereco) <= 140),
  cidade      text not null default '' check (char_length(cidade) <= 60),
  uf          text not null default '' check (uf = '' or uf ~ '^[A-Z]{2}$'),
  place_id    text check (place_id is null or char_length(place_id) <= 300),   -- Google Places id, later
  contatos    jsonb not null default '{}'::jsonb check (jsonb_typeof(contatos) = 'object'),
  horarios    jsonb not null default '[]'::jsonb check (jsonb_typeof(horarios) = 'array' and jsonb_array_length(horarios) <= 14),
  eventos     jsonb not null default '[]'::jsonb check (jsonb_typeof(eventos) = 'array' and jsonb_array_length(eventos) <= 12),
  criada_por  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- A cell belongs to (at most) one church; its leader keeps that church's profile.
alter table public.groups add column igreja_id uuid references public.churches (id) on delete set null;
create index groups_igreja on public.groups (igreja_id);

create table public.church_ties (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  vinculo    text not null check (vinculo in ('declarada', 'sem_igreja')),
  igreja_id  uuid references public.churches (id) on delete cascade,
  updated_at timestamptz not null default now(),
  check ((vinculo = 'declarada') = (igreja_id is not null))
);

alter table public.churches enable row level security;
alter table public.church_ties enable row level security;
revoke all on public.churches, public.church_ties from public, anon, authenticated;

-- ---------- Reading ----------

create or replace function public.church_json(c public.churches)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_build_object(
    'id', c.id, 'nome', c.nome, 'endereco', c.endereco, 'cidade', c.cidade, 'uf', c.uf, 'placeId', c.place_id,
    'contatos', c.contatos, 'horarios', c.horarios, 'eventos', c.eventos);
$$;

-- The live cell of the signed-in person (leader first), if any.
create or replace function public.my_live_cell()
returns table (grupo_id uuid, nome text, papel text, igreja_id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select g.id, g.nome, gm.papel, g.igreja_id
    from public.group_members gm join public.groups g on g.id = gm.grupo_id
   where gm.user_id = auth.uid() and public.church_group_live(g.id)
   order by (gm.papel = 'lider') desc, g.created_at desc
   limit 1;
$$;

create or replace function public.my_church()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  cell record;
  tie public.church_ties;
  c public.churches;
begin
  if me is null then return jsonb_build_object('vinculo', null, 'igreja', null, 'celula', null, 'podeEditar', false); end if;
  select * into cell from public.my_live_cell();
  if found then
    select * into c from public.churches where id = cell.igreja_id;
    return jsonb_build_object(
      'vinculo', 'oficial',
      'igreja', case when c.id is null then null else public.church_json(c) end,
      'celula', cell.nome,
      'podeEditar', cell.papel = 'lider');
  end if;
  select * into tie from public.church_ties where user_id = me;
  if not found then return jsonb_build_object('vinculo', null, 'igreja', null, 'celula', null, 'podeEditar', false); end if;
  select * into c from public.churches where id = tie.igreja_id;
  return jsonb_build_object(
    'vinculo', tie.vinculo,
    'igreja', case when c.id is null then null else public.church_json(c) end,
    'celula', null,
    'podeEditar', tie.vinculo = 'declarada' and c.criada_por = me);
end;
$$;

-- ---------- Writing ----------

-- Saves the church profile. The leader of a live cell saves the cell's church (with events).
-- Anyone else with Premium declares (or updates) the church they attend, without events.
create or replace function public.save_my_church(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  cell record;
  tie public.church_ties;
  leader boolean;
  church_id uuid;
  v_eventos jsonb;
begin
  if me is null then raise exception 'sem login'; end if;
  if jsonb_typeof(p) <> 'object' then raise exception 'dados inválidos'; end if;
  select * into cell from public.my_live_cell();
  if found and cell.papel <> 'lider' then raise exception 'só o líder da célula edita a igreja'; end if;
  leader := found;
  if not leader and not public.has_live_product(array['fundador', 'vitalicio', 'anual', 'mensal', 'igreja', 'igreja-100']) then
    raise exception 'cadastrar a igreja faz parte do Premium';
  end if;
  v_eventos := case when leader then coalesce(p -> 'eventos', '[]'::jsonb) else '[]'::jsonb end;

  if leader then
    church_id := cell.igreja_id;
  else
    select * into tie from public.church_ties where user_id = me;
    if found and tie.vinculo = 'declarada'
       and exists (select 1 from public.churches where id = tie.igreja_id and criada_por = me) then
      church_id := tie.igreja_id;
    end if;
  end if;

  if church_id is null then
    insert into public.churches (nome, endereco, cidade, uf, place_id, contatos, horarios, eventos, criada_por)
    values (btrim(p ->> 'nome'), btrim(coalesce(p ->> 'endereco', '')), btrim(coalesce(p ->> 'cidade', '')),
            upper(btrim(coalesce(p ->> 'uf', ''))), nullif(p ->> 'placeId', ''),
            coalesce(p -> 'contatos', '{}'::jsonb), coalesce(p -> 'horarios', '[]'::jsonb), v_eventos, me)
    returning id into church_id;
    if leader then
      update public.groups set igreja_id = church_id, updated_at = now() where id = cell.grupo_id;
    else
      insert into public.church_ties (user_id, vinculo, igreja_id) values (me, 'declarada', church_id)
      on conflict (user_id) do update set vinculo = 'declarada', igreja_id = excluded.igreja_id, updated_at = now();
    end if;
  else
    update public.churches
       set nome = btrim(p ->> 'nome'), endereco = btrim(coalesce(p ->> 'endereco', '')),
           cidade = btrim(coalesce(p ->> 'cidade', '')), uf = upper(btrim(coalesce(p ->> 'uf', ''))),
           place_id = nullif(p ->> 'placeId', ''), contatos = coalesce(p -> 'contatos', '{}'::jsonb),
           horarios = coalesce(p -> 'horarios', '[]'::jsonb), eventos = v_eventos, updated_at = now()
     where id = church_id;
  end if;
  return public.my_church();
end;
$$;

-- "Sou cristão, sem igreja local no momento" (not for someone inside a cell).
create or replace function public.set_no_church()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  if exists (select 1 from public.my_live_cell()) then raise exception 'você já está numa célula'; end if;
  insert into public.church_ties (user_id, vinculo, igreja_id) values (auth.uid(), 'sem_igreja', null)
  on conflict (user_id) do update set vinculo = 'sem_igreja', igreja_id = null, updated_at = now();
  return public.my_church();
end;
$$;

-- Undo a declared tie or "sem igreja" (the cell tie ends by leaving the group).
create or replace function public.clear_church_tie()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.church_ties where user_id = auth.uid();
  return public.my_church();
end;
$$;

revoke execute on function public.my_live_cell(), public.my_church(), public.save_my_church(jsonb),
  public.set_no_church(), public.clear_church_tie() from public, anon;
grant execute on function public.my_church(), public.save_my_church(jsonb), public.set_no_church(),
  public.clear_church_tie() to authenticated;
