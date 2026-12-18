-- 18. Chat : pièces jointes (photos, PDF) dans un espace de stockage privé (30/11/2026)
alter table public.chat add column if not exists file_path text;
alter table public.chat add column if not exists file_name text;
alter table public.chat add column if not exists file_type text;
alter table public.chat add column if not exists file_size int;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 5242880, array['image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists chat_files_read on storage.objects;
create policy chat_files_read on storage.objects for select to authenticated using (bucket_id = 'chat' and public.is_member());
drop policy if exists chat_files_add on storage.objects;
create policy chat_files_add on storage.objects for insert to authenticated with check (bucket_id = 'chat' and public.is_member() and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists chat_files_del on storage.objects;
create policy chat_files_del on storage.objects for delete to authenticated using (bucket_id = 'chat' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
