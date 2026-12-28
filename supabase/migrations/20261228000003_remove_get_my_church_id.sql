-- Remove public.get_my_church_id(): sobra da revisao de SECURITY DEFINER de 28/12/2026.
-- Sem uso em nenhuma policy, view ou funcao do banco, nem no codigo do estoque-clean e do poiema-store (so migrations antigas,
-- tipos gerados e testes). Sem cascade: se algo dependesse dela, o drop falharia.
--
-- ROLLBACK (definicao e grants de antes: postgres + authenticated + service_role, sem anon):
--   create or replace function public.get_my_church_id() returns uuid
--   language sql stable security definer set search_path to 'public' as $f$
--     select p.church_id from public.profiles p where p.id = auth.uid() and p.is_active;
--   $f$;
--   revoke all on function public.get_my_church_id() from public, anon;
--   grant execute on function public.get_my_church_id() to authenticated, service_role;
--   -- depois do rollback, regenere lib/supabase/database.types.ts.

drop function if exists public.get_my_church_id();
