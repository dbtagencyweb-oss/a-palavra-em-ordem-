-- Execute manually as a database administrator after creating the dedicated
-- user in Supabase Auth. Passwords belong exclusively in Supabase Auth.
-- Running this again renews the same courtesy grant for 30 days.
do $$
declare
  review_email constant text := 'avaliacao@apalavraemordem.com.br';
  review_user uuid;
begin
  select id into strict review_user
    from auth.users
   where lower(email) = review_email
     and email_confirmed_at is not null
     and encrypted_password is not null
     and encrypted_password <> ''
     and (banned_until is null or banned_until <= now());

  if exists (select 1 from public.admins where lower(email) = review_email) then
    raise exception 'A conta de avaliação consta na lista de administradores.';
  end if;

  insert into public.entitlements
    (user_id, email, product_code, origem, status, starts_at, expires_at,
     provider, order_id, preco_fundador)
  values
    (review_user, review_email, 'fundador', 'cortesia', 'ativo',
     now(), now() + interval '30 days', 'manual', 'hotmart-review', true)
  on conflict (provider, order_id, product_code) do update
    set user_id = excluded.user_id, email = excluded.email,
        origem = excluded.origem, status = excluded.status,
        starts_at = excluded.starts_at, expires_at = excluded.expires_at,
        preco_fundador = excluded.preco_fundador, updated_at = now();
end;
$$;
