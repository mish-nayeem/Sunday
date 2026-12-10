-- Admin → Website → Settings → Admin sounds: the admin's own click sounds,
-- uploaded from the admin. The files sit in the public 'sounds' bucket
-- (small audio only, 500 KB at most); which file is which sound, and its
-- volume, sit in site_settings 'admin_sounds'. Only the admin uploads,
-- lists or deletes; a replaced or deleted sound's file is deleted with it.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sounds', 'sounds', true, 512000, array[
  'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave',
  'audio/ogg', 'audio/webm', 'audio/mp4', 'audio/x-m4a', 'audio/aac'
])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admin uploads sounds" on storage.objects;
create policy "Admin uploads sounds" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'sounds' and public.is_admin());

drop policy if exists "Admin reads sounds" on storage.objects;
create policy "Admin reads sounds" on storage.objects
  for select to authenticated
  using (bucket_id = 'sounds' and public.is_admin());

drop policy if exists "Admin deletes sounds" on storage.objects;
create policy "Admin deletes sounds" on storage.objects
  for delete to authenticated
  using (bucket_id = 'sounds' and public.is_admin());
