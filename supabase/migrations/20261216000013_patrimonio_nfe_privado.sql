-- patrimonio-nfe: bucket privado, caminho no lugar da URL, politicas de storage por igreja.
-- Antes: bucket publico; anon lia tudo (patrimonio_nfe_public_select); qualquer logado lia/enviava em qualquer pasta;
-- sem politica de DELETE (o app so limpava o campo). Nenhum bem tinha nfe_file_url preenchido (0 linhas); o unico objeto
-- do bucket esta sem registro e foi mantido como esta.
-- Caminho: {church_id}/{timestamp}.{ext}. SELECT: vinculo ativo com a igreja do 1o segmento.
-- INSERT/DELETE: admin ativo da igreja do 1o segmento (is_church_admin). Segmento so vira uuid depois do regex (CASE).
--
-- ROLLBACK:
--   alter table public.patrimonio rename column nfe_file_path to nfe_file_url;
--   update storage.buckets set public = true where id = 'patrimonio-nfe';
--   drop policy "patrimonio_nfe_obj_select" on storage.objects; drop policy "patrimonio_nfe_obj_insert" on storage.objects;
--   drop policy "patrimonio_nfe_obj_delete" on storage.objects;
--   create policy patrimonio_nfe_insert on storage.objects for insert to authenticated with check (bucket_id = 'patrimonio-nfe');
--   create policy patrimonio_nfe_select on storage.objects for select to authenticated using (bucket_id = 'patrimonio-nfe');
--   create policy patrimonio_nfe_public_select on storage.objects for select to anon using (bucket_id = 'patrimonio-nfe');

alter table public.patrimonio rename column nfe_file_url to nfe_file_path;

update storage.buckets set public = false where id = 'patrimonio-nfe';

drop policy if exists patrimonio_nfe_insert on storage.objects;
drop policy if exists patrimonio_nfe_select on storage.objects;
drop policy if exists patrimonio_nfe_public_select on storage.objects;

create policy "patrimonio_nfe_obj_select" on storage.objects for select to authenticated
  using (
    bucket_id = 'patrimonio-nfe'
    and case when (storage.foldername(objects.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then exists (select 1 from public.user_churches uc
                   where uc.user_id = auth.uid() and uc.is_active and uc.church_id = ((storage.foldername(objects.name))[1])::uuid)
      else false end
  );

create policy "patrimonio_nfe_obj_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'patrimonio-nfe'
    and case when (storage.foldername(objects.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_church_admin(((storage.foldername(objects.name))[1])::uuid)
      else false end
  );

create policy "patrimonio_nfe_obj_delete" on storage.objects for delete to authenticated
  using (
    bucket_id = 'patrimonio-nfe'
    and case when (storage.foldername(objects.name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_church_admin(((storage.foldername(objects.name))[1])::uuid)
      else false end
  );
