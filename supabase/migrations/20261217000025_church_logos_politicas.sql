-- Bucket church-logos: escrita so por admin da igreja do caminho (ou super_admin).
-- Antes: logos_auth_upload deixava QUALQUER usuario autenticado gravar (INSERT) em qualquer pasta, e nao havia UPDATE
-- nem DELETE (o upsert da troca de logo, upload(..., { upsert: true }), dependia de UPDATE e falharia ao trocar um logo existente).
-- Agora (mesmo desenho de event-attachments; o app grava em "<church_id>/logo.<ext>"):
--   * INSERT, UPDATE (using e with check) e DELETE exigem bucket_id='church-logos', primeiro segmento do caminho = UUID
--     e is_church_admin(segmento1::uuid) OU get_my_role()='super_admin' (o super_admin cria a igreja e envia o logo sem vinculo ainda;
--     mesmo criterio de churches_insert/churches_update). Caminho fora do formato cai no ELSE false (sem erro de cast).
--   * logos_auth_upload removida. logos_public_read (SELECT publico) permanece: o bucket e publico e a selecao de igreja mostra o logo.
-- Nao mexe em outros buckets, tabelas nem funcoes. O objeto existente (<bnu>/logo.webp) nao e alterado.
--
-- ROLLBACK:
--   drop policy if exists church_logos_obj_insert on storage.objects;
--   drop policy if exists church_logos_obj_update on storage.objects;
--   drop policy if exists church_logos_obj_delete on storage.objects;
--   create policy logos_auth_upload on storage.objects for insert to public
--     with check (bucket_id = 'church-logos' and auth.uid() is not null);

create policy church_logos_obj_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'church-logos' and
  case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       then (public.is_church_admin(((storage.foldername(name))[1])::uuid) or (select public.get_my_role()) = 'super_admin')
       else false end
);

create policy church_logos_obj_update on storage.objects for update to authenticated
using (
  bucket_id = 'church-logos' and
  case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       then (public.is_church_admin(((storage.foldername(name))[1])::uuid) or (select public.get_my_role()) = 'super_admin')
       else false end
)
with check (
  bucket_id = 'church-logos' and
  case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       then (public.is_church_admin(((storage.foldername(name))[1])::uuid) or (select public.get_my_role()) = 'super_admin')
       else false end
);

create policy church_logos_obj_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'church-logos' and
  case when (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       then (public.is_church_admin(((storage.foldername(name))[1])::uuid) or (select public.get_my_role()) = 'super_admin')
       else false end
);

drop policy if exists logos_auth_upload on storage.objects;
