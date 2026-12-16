-- "Novo membro" (Membros → insert direto pelo navegador) falhava com 42501: members não tinha política de
-- INSERT para usuário logado (só service_role). Esta política libera o INSERT para admin/super_admin ativo
-- com vínculo ativo na igreja da linha: o church_id gravado precisa ser de uma igreja que ele administra.
-- O GRANT INSERT já existe para authenticated (conferido); não precisa de grant novo.
-- A unicidade (church_id, email) continua valendo, então o cadastro manual não duplica e o sync da planilha
-- encontra esse membro pelo e-mail (só registra o sheet_snapshot, sem sobrescrever dados).
--
-- ROLLBACK:
--   drop policy if exists "members: insercao por admin da igreja" on public.members;

drop policy if exists "members: insercao por admin da igreja" on public.members;
create policy "members: insercao por admin da igreja" on public.members
  for insert to authenticated
  with check (public.is_church_admin(church_id));
