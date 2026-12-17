-- E-mails of the Semeador invites, sent by the Edge Function convites-emails: the invitation itself,
-- the welcome, 5 days before the gift ends, when it ends, and (to the Semeador) when it ended.

-- One row per invite and e-mail, so each one goes out once. The row is written before sending; when
-- the address is refused it stays, with the reason, and nobody tries again.
create table public.convite_avisos (
  convite_id uuid not null references public.convites (id) on delete cascade,
  tipo       text not null check (tipo in ('convite', 'boas_vindas', 'dia25', 'dia30', 'semeador_fim')),
  sent_at    timestamptz not null default now(),
  erro       text,
  primary key (convite_id, tipo)
);
alter table public.convite_avisos enable row level security;
-- No policies: only the server writes and reads it.
revoke all on public.convite_avisos from anon, authenticated;
grant all on public.convite_avisos to service_role;

-- A plan of their own (not the gift): bought, from a family, a church or a courtesy.
create function public.has_own_plan(p_user uuid, p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.entitlements e
     where (e.user_id = p_user or lower(e.email) = lower(p_email))
       and e.product_code in ('fundador', 'anual', 'vitalicio', 'mensal', 'igreja', 'igreja-100')
       and e.status in ('ativo', 'cancelado') and (e.expires_at is null or e.expires_at > now()));
$$;

-- What to send now. Windows of a few days keep a late start from sending old news.
-- p_family: whether the Acesso Família has a checkout; without it the Semeador gets no suggestion.
create function public.sower_emails_due(p_family boolean default false)
returns table (convite_id uuid, tipo text, email text, nome text, outro_nome text, codigo text, usuario uuid, prazo timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  with due as (
    -- To the address the Semeador typed.
    select c.id, 'convite'::text as tipo, c.email_convidado as email, null::text as nome,
           public.given_first_name(c.semeador_id) as outro_nome, c.codigo, null::uuid as usuario, c.expira_convite_em as prazo
      from public.convites c
     where c.status = 'enviado' and c.email_convidado is not null and c.expira_convite_em > now() and public.sower_live(c.semeador_id)
    union all
    -- To the guest. Nothing more once they have a plan of their own or close the account.
    select c.id,
           case when c.acesso_ate <= now() then 'dia30' when c.acesso_ate <= now() + interval '5 days' then 'dia25' else 'boas_vindas' end,
           u.email::text, public.given_first_name(u.id), public.given_first_name(c.semeador_id), c.codigo, u.id, c.acesso_ate
      from public.convites c join auth.users u on u.id = c.convidado_id
     where c.status = 'aceito' and c.comprou_em is null and u.email is not null and not public.has_own_plan(u.id, u.email::text)
       and (c.acesso_ate <= now() + interval '5 days' or c.aceito_em > now() - interval '3 days')
       and c.acesso_ate > now() - interval '7 days'
    union all
    -- To the Semeador, when the gift ended and the person did not stay on their own.
    select c.id, 'semeador_fim', s.email::text, public.given_first_name(s.id), public.given_first_name(c.convidado_id), c.codigo, s.id, c.acesso_ate
      from public.convites c join auth.users s on s.id = c.semeador_id join auth.users g on g.id = c.convidado_id
     where p_family and c.status = 'aceito' and c.comprou_em is null and s.email is not null
       and c.acesso_ate <= now() and c.acesso_ate > now() - interval '7 days'
       and public.sower_live(s.id) and not public.has_own_plan(g.id, g.email::text)
       and not exists (select 1 from public.entitlements e where e.user_id = s.id and e.product_code = 'familia'
                        and e.status in ('ativo', 'cancelado') and (e.expires_at is null or e.expires_at > now()))
  )
  select d.id, d.tipo, d.email, d.nome, d.outro_nome, d.codigo, d.usuario, d.prazo
    from due d
   where not exists (select 1 from public.convite_avisos a where a.convite_id = d.id and a.tipo = d.tipo)
   order by d.prazo
   limit 200;
$$;

revoke all on function public.has_own_plan(uuid, text), public.sower_emails_due(boolean) from public, anon, authenticated;
grant execute on function public.sower_emails_due(boolean) to service_role;