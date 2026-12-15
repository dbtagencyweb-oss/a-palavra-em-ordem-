create table public.church_weekly_posts (
  grupo_id uuid primary key references public.groups (id) on delete cascade,
  semana date not null,
  mensagem text not null check (char_length(mensagem) <= 600),
  pergunta text not null check (char_length(pergunta) <= 280),
  check (mensagem <> '' or pergunta <> '')
);

alter table public.church_weekly_posts enable row level security;
revoke all on public.church_weekly_posts from public, anon, authenticated;

create function public.church_weekly_post(p_grupo uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('mensagem', post.mensagem, 'pergunta', post.pergunta)
    from public.church_weekly_posts post
    join public.groups g on g.id = post.grupo_id
   where g.id = p_grupo
     and post.semana = date_trunc('week', public.church_today()::timestamp)::date
     and public.church_group_live(g.id)
     and (g.lider_id = auth.uid() or exists (
       select 1 from public.group_members m
        where m.grupo_id = g.id and m.user_id = auth.uid() and m.papel = 'membro'
     ));
$$;

create function public.publish_church_weekly_post(p_grupo uuid, p_mensagem text, p_pergunta text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  mensagem_limpa text := btrim(coalesce(p_mensagem, ''), E' \n\r\t');
  pergunta_limpa text := btrim(coalesce(p_pergunta, ''), E' \n\r\t');
begin
  if not exists (
    select 1 from public.groups g
     where g.id = p_grupo and g.lider_id = auth.uid() and public.church_group_live(g.id)
  ) then
    raise exception 'Só o líder de um grupo ativo pode publicar.';
  end if;

  insert into public.church_weekly_posts (grupo_id, semana, mensagem, pergunta)
  values (p_grupo, date_trunc('week', public.church_today()::timestamp)::date, mensagem_limpa, pergunta_limpa)
  on conflict (grupo_id) do update
    set semana = excluded.semana, mensagem = excluded.mensagem, pergunta = excluded.pergunta
    where public.church_weekly_posts.semana <= excluded.semana;
  if not found then raise exception 'A semana mudou. Publique novamente.'; end if;

  return jsonb_build_object('mensagem', mensagem_limpa, 'pergunta', pergunta_limpa);
end;
$$;

revoke execute on function public.church_weekly_post(uuid) from public, anon;
revoke execute on function public.publish_church_weekly_post(uuid, text, text) from public, anon;
grant execute on function public.church_weekly_post(uuid) to authenticated;
grant execute on function public.publish_church_weekly_post(uuid, text, text) to authenticated;
