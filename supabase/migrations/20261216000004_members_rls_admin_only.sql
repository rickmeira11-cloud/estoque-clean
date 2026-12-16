-- members: leitura só para admin/super_admin ativo com vínculo ativo na igreja da linha.
-- Antes, qualquer usuário com vínculo ativo lia a linha inteira (telefone, endereço, nascimento,
-- sheet_snapshot). Hoje todas as contas ativas são admin/super_admin, então ninguém perde acesso;
-- o ajuste fecha a porta para operator/viewer que venham a existir.
--
-- ROLLBACK (desfaz esta migration):
--   drop policy if exists "members: leitura por admin da igreja" on public.members;
--   create policy "members: leitura por membro da igreja" on public.members for select
--     using (church_id in (select user_churches.church_id from public.user_churches
--                           where user_churches.user_id = auth.uid() and user_churches.is_active = true));
--   grant select on public.members to anon;
--   -- (is_church_admin é usada também por ministry_members; só apague a função depois de reverter a migration 05)
--   drop function if exists public.is_church_admin(uuid);

create or replace function public.is_church_admin(p_church uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_churches uc
    join public.profiles p on p.id = uc.user_id
    where uc.user_id = auth.uid()
      and uc.church_id = p_church
      and uc.is_active
      and p.is_active
      and p.role in ('admin', 'super_admin')
  );
$$;

revoke all on function public.is_church_admin(uuid) from public, anon;
grant execute on function public.is_church_admin(uuid) to authenticated;

drop policy if exists "members: leitura por membro da igreja" on public.members;
drop policy if exists "members: leitura por admin da igreja" on public.members;
create policy "members: leitura por admin da igreja" on public.members
  for select to authenticated
  using (public.is_church_admin(church_id));

-- a RLS já barrava o anon; o grant era só excesso
revoke select on public.members from anon;
