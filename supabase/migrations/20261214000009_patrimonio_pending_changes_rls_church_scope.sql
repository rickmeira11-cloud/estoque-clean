-- A política anterior (using true) deixava qualquer usuário logado ler e alterar
-- propostas de qualquer igreja. Mesmo padrão de Ministérios: super_admin sem
-- restrição; os demais só nas igrejas com vínculo ativo em user_churches.
-- O sync da planilha usa service_role e não passa pelo RLS.
drop policy if exists patr_pending_authenticated_all on public.patrimonio_pending_changes;
drop policy if exists patr_pending_church_scope on public.patrimonio_pending_changes;

create policy patr_pending_church_scope on public.patrimonio_pending_changes
  for all to authenticated
  using (
    (select role from public.get_my_profile()) = 'super_admin'
    or church_id in (
      select uc.church_id from public.user_churches uc
      where uc.user_id = auth.uid() and uc.is_active
    )
  )
  with check (
    (select role from public.get_my_profile()) = 'super_admin'
    or church_id in (
      select uc.church_id from public.user_churches uc
      where uc.user_id = auth.uid() and uc.is_active
    )
  );
