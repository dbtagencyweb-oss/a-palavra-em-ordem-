create table public.purchase_access_emails (
  provider text not null,
  order_id text not null,
  claimed_at timestamptz,
  sent_at timestamptz,
  primary key (provider, order_id)
);

alter table public.purchase_access_emails enable row level security;
revoke all on public.purchase_access_emails from public, anon, authenticated;
grant select, insert, update on public.purchase_access_emails to service_role;

-- Enqueue only new purchase events, within the same transaction as the entitlements.
create function public.queue_purchase_access_email()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  insert into public.purchase_access_emails (provider, order_id)
  values (new.provider, new.order_id)
  on conflict (provider, order_id) do nothing;
  return new;
end;
$$;

create trigger queue_purchase_access_email
after insert on public.payment_webhook_events
for each row
when (new.provider = 'hotmart' and new.effect = 'paid' and new.product_code in ('fundador', 'anual'))
execute function public.queue_purchase_access_email();

create function public.claim_purchase_access_email(p_provider text, p_order_id text)
returns jsonb
language plpgsql set search_path = ''
as $$
declare
  buyer_email text;
  lease timestamptz;
begin
  select e.email into buyer_email
  from public.entitlements e
  where e.provider = p_provider and e.order_id = p_order_id
    and e.product_code in ('fundador', 'anual') and e.origem = 'compra' and e.status = 'ativo'
    and (e.expires_at is null or e.expires_at > now())
  order by e.created_at desc, e.id limit 1;

  if buyer_email is null then return jsonb_build_object('state', 'skip'); end if;

  update public.purchase_access_emails
  set claimed_at = now()
  where provider = p_provider and order_id = p_order_id and sent_at is null
    and (claimed_at is null or claimed_at <= now() - interval '2 minutes')
  returning claimed_at into lease;

  if lease is not null then
    return jsonb_build_object('state', 'claimed', 'email', buyer_email, 'claimed_at', lease);
  end if;

  if exists (select 1 from public.purchase_access_emails
             where provider = p_provider and order_id = p_order_id and sent_at is null) then
    return jsonb_build_object('state', 'busy');
  end if;

  return jsonb_build_object('state', 'skip');
end;
$$;

revoke execute on function public.claim_purchase_access_email(text, text) from public, anon, authenticated;
grant execute on function public.claim_purchase_access_email(text, text) to service_role;
