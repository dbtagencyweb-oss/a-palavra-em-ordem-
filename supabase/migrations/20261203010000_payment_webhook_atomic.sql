create table public.payment_webhook_events (
  provider text not null,
  order_id text not null,
  product_code text not null,
  effect text not null,
  notification_id text,
  occurred_at timestamptz not null,
  primary key (provider, order_id, product_code, effect)
);

create unique index payment_webhook_notification
  on public.payment_webhook_events (provider, notification_id)
  where notification_id is not null;

alter table public.payment_webhook_events enable row level security;
revoke all on public.payment_webhook_events from public, anon, authenticated;
grant select, insert on public.payment_webhook_events to service_role;
grant insert on public.webhook_log to service_role;
grant select, insert, update on public.entitlements to service_role;
grant insert on public.fundador_excedentes to service_role;

create function public.payment_webhook_snapshot(p_email text, p_count_seats boolean)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'rows', coalesce(jsonb_agg(to_jsonb(e) order by e.id), '[]'::jsonb),
    'sold', case when p_count_seats then public.fundadores_vendidos() end
  )
  from public.entitlements e where e.email = p_email;
$$;

create function public.commit_payment_webhook(
  p_event jsonb, p_snapshot jsonb, p_rows jsonb, p_seat_limit integer
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_provider text := p_event->>'provider';
  v_order text := p_event->>'orderId';
  v_product text := p_event->>'product';
  v_kind text := p_event->>'kind';
  v_email text := p_event->>'email';
  v_notification text := p_event->>'notificationId';
  v_at timestamptz := (p_event->>'at')::timestamptz;
  v_effect text := case when v_kind in ('approved', 'renewed') then 'paid' else v_kind end;
  v_count_seats boolean := v_product = 'fundador' and v_kind = 'approved';
begin
  -- Serialize webhook commits, including purchases competing for the last Founder seat.
  perform pg_catalog.pg_advisory_xact_lock(9132154, 1);
  if exists (
    select 1 from public.payment_webhook_events e
    where e.provider = v_provider
      and (e.notification_id = v_notification
        or (e.order_id = v_order and e.product_code = v_product and e.effect = v_effect))
  ) then
    return 'duplicate';
  end if;

  if exists (
    select 1 from public.payment_webhook_events e
    where e.provider = v_provider and e.order_id = v_order and e.product_code = v_product
      and ((v_effect = 'paid' and e.effect in ('refunded', 'chargeback', 'canceled', 'expired'))
        or (v_effect in ('canceled', 'expired') and e.effect in ('refunded', 'chargeback')))
  ) or (v_effect = 'paid' and exists (
    select 1 from public.entitlements e
    where e.provider = v_provider and e.order_id = v_order and e.product_code = v_product
      and (e.status in ('reembolsado', 'expirado')
        or (e.status = 'cancelado' and e.expires_at <= v_at))
  )) then
    return 'superseded';
  end if;

  perform 1 from public.entitlements where email = v_email order by id for update;
  if public.payment_webhook_snapshot(v_email, v_count_seats) is distinct from p_snapshot then
    return 'retry';
  end if;

  insert into public.payment_webhook_events
    (provider, order_id, product_code, effect, notification_id, occurred_at)
  values (v_provider, v_order, v_product, v_effect, v_notification, v_at);

  insert into public.entitlements as e (
    user_id, email, product_code, origem, status, starts_at, expires_at, provider,
    order_id, subscription_id, grupo_id, cobranca_falhou_em, src, preco_fundador, updated_at
  )
  select r.user_id, r.email, r.product_code, r.origem, r.status, r.starts_at, r.expires_at,
    r.provider, r.order_id, r.subscription_id, r.grupo_id, r.cobranca_falhou_em, r.src,
    coalesce(r.preco_fundador, false), now()
  from jsonb_populate_recordset(null::public.entitlements, p_rows) r
  on conflict (provider, order_id, product_code) do update set
    user_id = coalesce(excluded.user_id, e.user_id),
    email = excluded.email,
    status = excluded.status,
    starts_at = excluded.starts_at,
    expires_at = excluded.expires_at,
    subscription_id = excluded.subscription_id,
    cobranca_falhou_em = excluded.cobranca_falhou_em,
    src = coalesce(excluded.src, e.src),
    preco_fundador = excluded.preco_fundador,
    updated_at = now();

  if v_count_seats and exists (
    select 1 from jsonb_populate_recordset(null::public.entitlements, p_rows) r
    where r.product_code = 'fundador' and r.preco_fundador = false
  ) then
    insert into public.fundador_excedentes (email, provider, order_id, vendidos, limite)
    values (v_email, v_provider, v_order, (p_snapshot->>'sold')::integer, p_seat_limit)
    on conflict (provider, order_id) do nothing;
  end if;
  return 'applied';
end;
$$;

revoke execute on function public.payment_webhook_snapshot(text, boolean) from public, anon, authenticated;
revoke execute on function public.commit_payment_webhook(jsonb, jsonb, jsonb, integer) from public, anon, authenticated;
grant execute on function public.payment_webhook_snapshot(text, boolean) to service_role;
grant execute on function public.commit_payment_webhook(jsonb, jsonb, jsonb, integer) to service_role;
