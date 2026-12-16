-- event-attachments: bucket privado, caminho no lugar da URL, politicas de storage por igreja.
-- Estado anterior: bucket publico; 3 politicas de storage.objects para PUBLIC conferindo so o bucket (anon enviava/apagava/listava).
-- A tabela tinha 0 linhas e o bucket 0 objetos, entao nao ha migracao de dados.
-- Caminho do arquivo: {church_id}/{event_id}/{arquivo}.
--   INSERT/DELETE: admin ativo da igreja do 1o segmento (is_church_admin) e 2o segmento = evento dessa mesma igreja.
--   SELECT: vinculo ativo com a igreja do 1o segmento. Segmentos so viram uuid depois de validados por regex (CASE).
--
-- ROLLBACK:
--   alter table public.event_attachments rename column file_path to file_url;
--   update storage.buckets set public = true where id = 'event-attachments';
--   drop policy "event_attachments_obj_select" on storage.objects; drop policy "event_attachments_obj_insert" on storage.objects;
--   drop policy "event_attachments_obj_delete" on storage.objects;
--   create policy event_attachments_storage_insert on storage.objects for insert with check (bucket_id = 'event-attachments');
--   create policy event_attachments_storage_select on storage.objects for select using (bucket_id = 'event-attachments');
--   create policy event_attachments_storage_delete on storage.objects for delete using (bucket_id = 'event-attachments');

alter table public.event_attachments rename column file_url to file_path;

update storage.buckets set public = false where id = 'event-attachments';

drop policy if exists event_attachments_storage_insert on storage.objects;
drop policy if exists event_attachments_storage_select on storage.objects;
drop policy if exists event_attachments_storage_delete on storage.objects;

create policy "event_attachments_obj_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'event-attachments'
    and case when (storage.foldername(objects.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then exists (select 1 from public.user_churches uc
                   where uc.user_id = auth.uid() and uc.is_active and uc.church_id = ((storage.foldername(objects.name))[1])::uuid)
      else false end
  );

create policy "event_attachments_obj_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'event-attachments'
    and case when (storage.foldername(objects.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              and (storage.foldername(objects.name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_church_admin(((storage.foldername(objects.name))[1])::uuid)
           and exists (select 1 from public.events e
                       where e.id = ((storage.foldername(objects.name))[2])::uuid and e.church_id = ((storage.foldername(objects.name))[1])::uuid)
      else false end
  );

create policy "event_attachments_obj_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'event-attachments'
    and case when (storage.foldername(objects.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              and (storage.foldername(objects.name))[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_church_admin(((storage.foldername(objects.name))[1])::uuid)
           and exists (select 1 from public.events e
                       where e.id = ((storage.foldername(objects.name))[2])::uuid and e.church_id = ((storage.foldername(objects.name))[1])::uuid)
      else false end
  );
