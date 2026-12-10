-- Admin sounds (20261210120000_admin_sounds): a public bucket of small audio
-- files that only the admin can upload to, list or delete. Rolled back.
\set ON_ERROR_STOP 1
begin;

do $$
declare b record; n int;
begin
  select * into b from storage.buckets where id = 'sounds';
  if b.id is null or not b.public or b.file_size_limit <> 512000 or not ('audio/mpeg' = any(b.allowed_mime_types)) or 'image/png' = any(b.allowed_mime_types) then
    raise exception 'sounds bucket wrong: %', row_to_json(b);
  end if;
  select count(*) into n from pg_policies
   where schemaname = 'storage' and tablename = 'objects'
     and policyname in ('Admin uploads sounds', 'Admin reads sounds', 'Admin deletes sounds')
     and roles = '{authenticated}' and coalesce(qual, with_check) like '%sounds%is_admin()%';
  if n <> 3 then raise exception 'expected 3 admin-only sound policies, got %', n; end if;
  raise notice 'ok: sounds bucket and its admin-only policies';
end $$;

rollback;
