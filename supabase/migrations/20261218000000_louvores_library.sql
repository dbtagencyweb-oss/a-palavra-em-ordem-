-- Louvores library: the private "louvores" bucket and who may read each folder.
--   livre/<slug>.m4a, livre/<slug>.letra.json         any visitor (a free sample, if one is ever chosen)
--   semeador/<slug>.m4a, semeador/<slug>.letra.json   only Semeadores
--   rascunho/...                                      nobody through the API (uploads and reviews use the service role)
-- Clients only ever get short-lived signed URLs (createSignedUrl), and signing runs this policy,
-- so the check lives in the database, not in the interface.
-- Stands on its own: it does not need the invites migration (20261217000000), whose can_access('louvores')
-- is this same has_founder_expansions() rule. Safe to run again.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('louvores', 'louvores', false, 31457280, -- 30 MB per file
        array['audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'application/json'])
on conflict (id) do update
   set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "louvores: livre" on storage.objects;
create policy "louvores: livre" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'louvores' and (storage.foldername(name))[1] = 'livre');

drop policy if exists "louvores: semeadores" on storage.objects;
create policy "louvores: semeadores" on storage.objects
  for select to authenticated
  using (bucket_id = 'louvores' and (storage.foldername(name))[1] = 'semeador' and public.has_founder_expansions());

-- No insert, update or delete policy: only the service role (the upload script) writes to the bucket.

commit;
