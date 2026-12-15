insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', false, 262144, array['image/jpeg'])
on conflict (id) do nothing;

create policy "profile avatar: own object"
on storage.objects for all to authenticated
using (bucket_id = 'profile-avatars' and name = (select auth.uid())::text || '/avatar.jpg')
with check (bucket_id = 'profile-avatars' and name = (select auth.uid())::text || '/avatar.jpg');
