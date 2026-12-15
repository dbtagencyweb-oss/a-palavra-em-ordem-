-- Keep the base Premium plan and standalone purchases independent of the Founder bundle.
insert into public.products (code, nome, tipo)
values ('guia-atlas', 'Atlas de Personagens da Bíblia', 'avulso')
on conflict (code) do nothing;

create or replace function public.has_founder_expansions()
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1 from public.entitlements e
     where e.product_code in ('fundador', 'vitalicio')
       and e.origem in ('compra', 'cortesia')
       and (e.preco_fundador or (e.product_code = 'vitalicio' and e.origem = 'compra'))
       and e.status in ('ativo', 'cancelado')
       and (e.expires_at is null or e.expires_at > now())
  );
$$;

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
      then public.has_live_product(array['fundador', 'anual', 'vitalicio', 'mensal', 'igreja', 'igreja-100'])
    when content = 'download-mapa-impresso' then public.has_live_product(array['mapa-impresso']) or public.has_founder_expansions()
    when content = 'modo-audio-completo' then public.has_live_product(array['audio']) or public.has_founder_expansions()
    when content like 'estudo-%' or content like 'guia-%' then exists (
      select 1 from public.products p where p.code = content
        and (public.has_live_product(array[p.code]) or public.has_founder_expansions())
    )
    else false
  end;
$$;

alter policy "downloads: buyers of the printable map" on storage.objects
  using (bucket_id = 'downloads' and public.can_access('download-mapa-impresso'));

alter policy "lesson-audio: buyers of Modo Áudio" on storage.objects
  using (bucket_id = 'lesson-audio' and public.can_access('modo-audio-completo'));
