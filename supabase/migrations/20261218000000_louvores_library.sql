-- Louvores library: access per folder in the private "louvores" bucket.
--   livre/<slug>.m4a, livre/<slug>.letra.json         any visitor (a free sample, if one is ever chosen)
--   semeador/<slug>.m4a, semeador/<slug>.letra.json   only where can_access('louvores') is true (Semeadores today)
--   rascunho/...                                      nobody through the API (uploads and reviews use the service role)
-- Clients only ever get short-lived signed URLs (createSignedUrl), and signing runs this policy,
-- so the check lives in the database, not in the interface.
-- NOT APPLIED. Review before running it on any project.

update storage.buckets
   set public = false,
       file_size_limit = 31457280, -- 30 MB per file
       allowed_mime_types = array['audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/mpeg', 'application/json']
 where id = 'louvores';

drop policy if exists "louvores: semeadores" on storage.objects;

create policy "louvores: livre" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'louvores' and (storage.foldername(name))[1] = 'livre');

create policy "louvores: semeadores" on storage.objects
  for select to authenticated
  using (bucket_id = 'louvores' and (storage.foldername(name))[1] = 'semeador' and public.can_access('louvores'));

-- No insert, update or delete policy: only the service role (the upload script) writes to the bucket.
