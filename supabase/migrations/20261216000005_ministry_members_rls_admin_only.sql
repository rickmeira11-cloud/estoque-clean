-- ministry_members guarda cópia de dados pessoais (name, phone, email). A leitura era liberada para
-- qualquer usuário que enxergasse o ministério. Agora: só admin/super_admin ativo da igreja do ministério
-- (usa is_church_admin, criada na migration 04). A política de escrita (ministry_members_write, FOR ALL)
-- não muda.
--
-- ROLLBACK (desfaz esta migration):
--   drop policy if exists ministry_members_select on public.ministry_members;
--   create policy ministry_members_select on public.ministry_members for select
--     using (exists (select 1 from public.ministries m where m.id = ministry_members.ministry_id));

drop policy if exists ministry_members_select on public.ministry_members;
create policy ministry_members_select on public.ministry_members
  for select to authenticated
  using (exists (
    select 1 from public.ministries m
    where m.id = ministry_members.ministry_id and public.is_church_admin(m.church_id)
  ));

