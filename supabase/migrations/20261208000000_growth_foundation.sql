-- First-party commercial events use the existing events store and a restricted ingest RPC.
create policy "growth events require validated ingestion" on public.events as restrictive
  for insert to anon, authenticated with check (left(name, 7) <> 'growth_');

create index growth_events_visitor_history on public.events (anon_id, created_at desc)
  where left(name, 7) = 'growth_';
create unique index growth_checkout_code on public.events ((props->>'checkout'))
  where name = 'growth_checkout_clicked';
create unique index growth_signup_account on public.events (user_id)
  where name = 'growth_signup_completed' and user_id is not null;
create index growth_receipt_lookup on public.payment_webhook_events (provider, order_id, product_code, occurred_at);
create index growth_receipt_checkout on public.payment_webhook_events (checkout_source,occurred_at,order_id)
  where provider='hotmart' and effect='paid';

create function public.growth_capture(p_kind text, p_visitor text, p_tags jsonb, p_checkout text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  tags jsonb;
  actor uuid;
begin
  if p_kind is null or p_kind not in ('landing_view','touch','checkout_clicked','signup_completed')
     or p_visitor is null or p_visitor !~ '^[0-9a-f]{32}$'
     or jsonb_typeof(p_tags) is distinct from 'object' or length(p_tags::text) > 1800 then
    raise exception 'evento inválido' using errcode = '22023';
  end if;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into tags
  from jsonb_each(p_tags)
  where key in ('utm_source','utm_medium','utm_campaign','utm_content','utm_term','utm_id',
    'campaign_id','adset_id','ad_id','creative_id','placement','partner_code','referral_code')
    and jsonb_typeof(value) = 'string' and (value #>> '{}') ~ '^[a-z0-9][a-z0-9._-]{0,79}$'
    and (value #>> '{}') !~ '^(publico-|[0-9]{11}$)';
  if p_kind = 'checkout_clicked' and (p_checkout is null or p_checkout !~ '^g[0-9a-f]{28}$') then
    raise exception 'código de checkout inválido' using errcode = '22023';
  end if;
  if p_kind = 'signup_completed' then
    select u.id into actor from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null
      and u.created_at >= now() - interval '1 day'
      and not exists (select 1 from public.entitlements e where e.origem='compra'
        and (e.user_id=u.id or e.email=lower(u.email)) and e.created_at <= u.email_confirmed_at);
    if actor is null then return; end if;
  end if;
  -- Serialize volume checks for the pseudonym. Payment records use the signed webhook only.
  perform pg_advisory_xact_lock(hashtextextended('growth:' || p_visitor, 0));
  if (select count(*) from public.events where left(name, 7)='growth_' and anon_id=p_visitor
      and created_at >= now() - interval '1 minute') >= 20 then return; end if;
  insert into public.events(name, anon_id, user_id, props)
  values ('growth_' || p_kind, p_visitor, actor,
    case when p_kind = 'checkout_clicked' then jsonb_build_object('checkout',p_checkout)
      when p_kind in ('landing_view','touch') then tags else '{}'::jsonb end)
  on conflict do nothing;
end;
$$;
revoke all on function public.growth_capture(text,text,jsonb,text) from public;
grant execute on function public.growth_capture(text,text,jsonb,text) to anon, authenticated;

create table public.growth_media_costs (
  day date not null,
  channel text not null check (channel ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  campaign text not null check (campaign ~ '^[a-z0-9][a-z0-9._-]{0,79}$'),
  adset text not null default '' check (adset ~ '^[a-z0-9._-]{0,80}$'),
  creative text not null default '' check (creative ~ '^[a-z0-9._-]{0,80}$'),
  amount numeric(14,2) not null check (amount >= 0 and amount < 1000000000),
  impressions bigint check (impressions between 0 and 1000000000),
  clicks bigint check (clicks between 0 and 1000000000),
  updated_at timestamptz not null default now(),
  primary key (day, channel, campaign, adset, creative)
);
alter table public.growth_media_costs enable row level security;
revoke all on public.growth_media_costs from public, anon, authenticated;

create function public.admin_growth_save_costs(p_rows jsonb, p_replace boolean default false)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  row_data record;
  changed integer := 0;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'acesso restrito' using errcode='42501'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 300 then
    raise exception 'Use entre 1 e 300 linhas.';
  end if;
  -- A campaign/day uses either campaign total, ad-set totals, or creative rows.
  perform pg_advisory_xact_lock(9132154, 20);
  if exists (
    select 1 from jsonb_to_recordset(p_rows) r(day date,channel text,campaign text,adset text,creative text)
    group by day,channel,campaign,coalesce(adset,''),coalesce(creative,'') having count(*) > 1
  ) then raise exception 'Há linhas duplicadas no lote.'; end if;
  for row_data in select * from jsonb_to_recordset(p_rows)
    as x(day date, channel text, campaign text, adset text, creative text, amount numeric, impressions bigint, clicks bigint)
  loop
    row_data.adset := coalesce(row_data.adset,'');
    row_data.creative := coalesce(row_data.creative,'');
    if row_data.amount <> round(row_data.amount,2) or
       (row_data.impressions is not null and row_data.clicks > row_data.impressions) or
       (row_data.creative <> '' and row_data.adset = '') then raise exception 'Precisão monetária, cliques ou nível de custo inválido.'; end if;
    if exists (select 1 from public.growth_media_costs c
      where (c.day,c.channel,c.campaign)=(row_data.day,row_data.channel,row_data.campaign)
        and ((c.adset='')<>(row_data.adset='') or (c.creative='')<>(row_data.creative=''))) then
      raise exception 'Há custos em níveis diferentes na mesma campanha e data.';
    end if;
    insert into public.growth_media_costs(day,channel,campaign,adset,creative,amount,impressions,clicks)
    values (row_data.day,row_data.channel,row_data.campaign,row_data.adset,row_data.creative,row_data.amount,row_data.impressions,row_data.clicks)
    on conflict (day,channel,campaign,adset,creative) do update set amount=excluded.amount,
      impressions=excluded.impressions, clicks=excluded.clicks, updated_at=now() where p_replace is true;
    if not found then raise exception 'Já existe um custo com essa chave. Autorize a atualização para substituir.'; end if;
    changed := changed + 1;
  end loop;
  return changed;
end;
$$;
revoke all on function public.admin_growth_save_costs(jsonb,boolean) from public, anon;
grant execute on function public.admin_growth_save_costs(jsonb,boolean) to authenticated;

create table public.growth_links (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(label) between 1 and 100),
  url text not null check (length(url)<=1800 and url ~
    '^https://(app\.)?apalavraemordem\.com\.br(/lp/?|/)?(\?(utm_(source|medium|campaign|content|term|id)|campaign_id|adset_id|ad_id|creative_id|placement|partner_code|referral_code)=[a-z0-9][a-z0-9._-]{0,79}(&(utm_(source|medium|campaign|content|term|id)|campaign_id|adset_id|ad_id|creative_id|placement|partner_code|referral_code)=[a-z0-9][a-z0-9._-]{0,79})*)?$'),
  created_at timestamptz not null default now()
);
alter table public.growth_links enable row level security;
revoke all on public.growth_links from public, anon, authenticated;
grant select,insert on public.growth_links to authenticated;
create policy "admin growth links read" on public.growth_links for select to authenticated using (public.is_admin());
create policy "admin growth links insert" on public.growth_links for insert to authenticated with check (public.is_admin());
create function public.admin_growth_report(p_from date,p_to date,p_model text default 'last',p_days integer default 30,p_filters jsonb default '{}')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  start_at timestamptz := p_from::timestamp at time zone 'America/Sao_Paulo';
  end_at timestamptz := (p_to+1)::timestamp at time zone 'America/Sao_Paulo';
  report jsonb;
begin
  if auth.uid() is null or not public.is_admin() then raise exception 'acesso restrito' using errcode='42501'; end if;
  if p_from is null or p_to is null or p_to-p_from not between 0 and 365
    or p_model not in ('first','last') or p_model is null or p_days is null or p_days not between 1 and 30
    then raise exception 'Período ou modelo inválido.'; end if;
  with reversal as (
    select distinct on (provider,order_id,product_code) provider,order_id,product_code,effect,occurred_at
    from public.payment_webhook_events where effect in ('refunded','chargeback') and occurred_at<end_at
    order by provider,order_id,product_code,occurred_at,effect
  ), paid as (
    select w.*, r.occurred_at as reversed_at,r.effect as reversal_kind,
      checkout.anon_id as visitor, checkout.created_at as clicked_at,
      (select lower(e.email) from public.entitlements e where (e.provider,e.order_id,e.product_code)
        =(w.provider,w.order_id,w.product_code) and e.origem='compra') as buyer
    from public.payment_webhook_events w
    left join reversal r using (provider,order_id,product_code)
    left join public.events checkout on checkout.name='growth_checkout_clicked'
      and checkout.props->>'checkout'=w.checkout_source
      and checkout.created_at between w.occurred_at-make_interval(days=>p_days) and w.occurred_at+interval '2 minutes'
      and w.provider='hotmart' and not exists (select 1 from public.payment_webhook_events old
        where old.provider='hotmart' and old.effect='paid' and old.checkout_source=w.checkout_source
          and (old.occurred_at,old.order_id,old.product_code)<(w.occurred_at,w.order_id,w.product_code))
    where w.effect='paid' and (w.occurred_at>=start_at or r.occurred_at>=start_at) and w.occurred_at<end_at
  ), facts as (
    select e.anon_id as visitor,e.created_at as at,e.created_at as touch_at,e.name as kind,
      null::text as offer,null::numeric as amount,null::text as currency,null::text as buyer,null::date as sale_day,false as reversed
    from public.events e where e.name in ('growth_landing_view','growth_signup_completed','growth_checkout_clicked')
      and e.created_at>=start_at and e.created_at<end_at
    union all
    select visitor,occurred_at,clicked_at,'purchase',product_code,amount,currency,buyer,(occurred_at at time zone 'America/Sao_Paulo')::date,reversed_at is not null
    from paid where occurred_at>=start_at
    union all
    select visitor,reversed_at,clicked_at,reversal_kind,product_code,amount,currency,null,(occurred_at at time zone 'America/Sao_Paulo')::date,false
    from paid where reversed_at>=start_at
  ), attributed as (
    select (f.at at time zone 'America/Sao_Paulo')::date as day,
      f.kind,f.offer,f.amount,f.currency,f.buyer,f.sale_day,f.visitor,f.at,f.reversed,
      coalesce(tags.props->>'utm_source', case when tags.props ? 'partner_code' then 'parceiro'
        when tags.props ? 'referral_code' then 'indicacao' else 'nao_atribuido' end) as channel,
      coalesce(tags.props->>'campaign_id',tags.props->>'utm_id',tags.props->>'utm_campaign','') as campaign,
      coalesce(tags.props->>'adset_id','') as adset,
      coalesce(tags.props->>'creative_id',tags.props->>'ad_id',tags.props->>'utm_content','') as creative,
      coalesce(tags.props->>'partner_code',tags.props->>'referral_code','') as partner,
      coalesce(tags.props->>'utm_medium','') as medium,
      exists (select 1 from public.events s where s.anon_id=f.visitor and s.name='growth_signup_completed'
        and s.created_at<=f.touch_at and s.created_at>=f.touch_at-make_interval(days=>p_days)) as after_signup
    from facts f
    left join lateral (
      select e.props from public.events e where e.anon_id=f.visitor and e.name in ('growth_touch','growth_landing_view')
        and e.created_at between f.touch_at-make_interval(days=>p_days) and f.touch_at
        and (e.props ? 'utm_source' or e.props ? 'partner_code' or e.props ? 'referral_code')
      order by case when p_model='first' then e.created_at end asc,
        case when p_model='last' then e.created_at end desc,
        case when p_model='first' then e.id end asc,e.id desc
      limit 1
    ) tags on true
  ), rows as (
    select day,kind,offer,currency,channel,campaign,adset,creative,partner,medium,after_signup,sale_day,
      count(*) as quantity,sum(amount) as amount,count(amount) as priced,
      count(buyer) as granted,count(*) filter(where reversed) as reversed
    from attributed
    group by day,kind,offer,currency,channel,campaign,adset,creative,partner,medium,after_signup,sale_day
  ), paid_buyers as (
    select a.buyer,a.day,a.channel,a.campaign,a.creative
    from attributed a
    where a.kind='purchase' and a.buyer is not null and a.partner=''
      and a.medium in ('paid','paid_social','paid_search','display','cpc','ppc','cpm')
      and coalesce(p_filters->>'partner','')='' and coalesce(p_filters->>'offer','')=''
      and (coalesce(p_filters->>'channel','')='' or a.channel=p_filters->>'channel')
      and (coalesce(p_filters->>'campaign','')='' or a.campaign=p_filters->>'campaign')
      and (coalesce(p_filters->>'creative','')='' or a.creative=p_filters->>'creative')
      and exists (select 1 from public.growth_media_costs c where (c.day,c.channel,c.campaign)=(a.day,a.channel,a.campaign)
        and (c.adset='' or c.adset=a.adset) and (c.creative='' or c.creative=a.creative)
        and (coalesce(p_filters->>'creative','')='' or c.creative=p_filters->>'creative'))
  ), buyers as (
    select day,channel,campaign,creative,count(distinct buyer) as quantity from paid_buyers
    group by grouping sets ((),(day),(channel,campaign),(channel,campaign,creative))
  ), cohort as (
    select count(distinct a.visitor) as visitors,
      count(distinct a.visitor) filter (where exists (select 1 from facts s
        where s.kind='growth_signup_completed' and s.visitor=a.visitor and s.at>=a.at)) as signups
    from attributed a where a.kind='growth_landing_view' and coalesce(p_filters->>'offer','')=''
      and (coalesce(p_filters->>'channel','')='' or a.channel=p_filters->>'channel')
      and (coalesce(p_filters->>'campaign','')='' or a.campaign=p_filters->>'campaign')
      and (coalesce(p_filters->>'creative','')='' or a.creative=p_filters->>'creative')
      and (coalesce(p_filters->>'partner','')='' or a.partner=p_filters->>'partner')
  )
  select jsonb_build_object('facts',coalesce((select jsonb_agg(to_jsonb(r) order by r.day) from rows r),'[]'::jsonb),
    'costs',coalesce((select jsonb_agg(to_jsonb(c) order by c.day) from public.growth_media_costs c
      where c.day between p_from and p_to),'[]'::jsonb),
    'buyers',coalesce((select jsonb_agg(to_jsonb(b)) from buyers b),'[]'::jsonb),
    'cohort',(select to_jsonb(c) from cohort c)) into report;
  return report;
end;
$$;
revoke all on function public.admin_growth_report(date,date,text,integer,jsonb) from public, anon;
grant execute on function public.admin_growth_report(date,date,text,integer,jsonb) to authenticated;
