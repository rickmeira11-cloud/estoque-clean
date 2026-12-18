-- Reconstruida do historico (versao original 20261119181340). Idempotente.
-- Obs.: o grant a anon foi revogado depois (revoke_anon_gestoque); esta migration roda antes dela.
-- Rollback: drop policy if exists "members: edicao por admin" on public.members;
ALTER TABLE public.members ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

GRANT SELECT ON public.members TO authenticated;
GRANT SELECT ON public.members TO anon;
GRANT ALL   ON public.members TO service_role;
GRANT UPDATE ON public.members TO authenticated;
GRANT INSERT ON public.members TO authenticated;

DROP POLICY IF EXISTS "members: edicao por admin" ON public.members;
CREATE POLICY "members: edicao por admin"
  ON public.members
  FOR UPDATE
  USING (
    church_id IN (
      SELECT uc.church_id FROM user_churches uc WHERE uc.user_id = auth.uid() AND uc.is_active = true
    )
    AND (
      SELECT p.role FROM profiles p WHERE p.id = auth.uid()
    ) IN ('admin', 'super_admin')
  );

GRANT INSERT ON public.audit_log TO authenticated;
