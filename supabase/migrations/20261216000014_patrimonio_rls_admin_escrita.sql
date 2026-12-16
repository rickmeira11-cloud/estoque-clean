-- patrimonio, patrimonio_manutencoes, patrimonio_movimentacoes, patrimonio_pending_changes:
-- Antes: uma politica FOR ALL por tabela para qualquer authenticated com vinculo (inclusive desativado) com a igreja
-- (via profiles.church_id UNION user_churches sem checar is_active), sem checar papel: viewer escrevia e apagava.
-- Agora:
--   LEITURA (patrimonio, manutencoes, movimentacoes): vinculo ATIVO com a igreja e perfil ativo (is_church_member).
--   ESCRITA (insert/update/delete): so admin ativo da igreja (is_church_admin; inclui super_admin com vinculo ativo).
--   pending_changes: leitura E escrita so admin da igreja (a rota de sync usa service_role e ignora RLS).
--   TRUNCATE revogado de authenticated nas 4 tabelas.
-- responsible_person (movimentacoes) continua legivel por quem le a tabela.
--
-- ROLLBACK:
--   drop policy ... (as 4+12 politicas abaixo) e recriar, em cada tabela, a politica antiga, FOR ALL to authenticated:
--     using/with check (church_id IN (SELECT profiles.church_id FROM profiles WHERE profiles.id = auth.uid()
--                                     UNION SELECT user_churches.church_id FROM user_churches WHERE user_churches.user_id = auth.uid()))
--     nomes antigos: patrimonio_church, patrimonio_manut_church, patrimonio_mov_church;
--     pending_changes: patr_pending_church_scope (super_admin OU church_id nos vinculos do usuario).
--   grant truncate on public.patrimonio, public.patrimonio_manutencoes, public.patrimonio_movimentacoes,
--     public.patrimonio_pending_changes to authenticated;
--   drop function public.is_church_member(uuid);

create or replace function public.is_church_member(p_church uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.user_churches uc join public.profiles p on p.id = uc.user_id
    where uc.user_id = auth.uid() and uc.church_id = p_church and uc.is_active and p.is_active
  );
$$;
revoke all on function public.is_church_member(uuid) from public, anon;
grant execute on function public.is_church_member(uuid) to authenticated, service_role;

drop policy if exists patrimonio_church on public.patrimonio;
drop policy if exists patrimonio_manut_church on public.patrimonio_manutencoes;
drop policy if exists patrimonio_mov_church on public.patrimonio_movimentacoes;
drop policy if exists patr_pending_church_scope on public.patrimonio_pending_changes;

do $$
declare t text;
begin
  foreach t in array array['patrimonio','patrimonio_manutencoes','patrimonio_movimentacoes'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_church_member(church_id))', t || ': leitura por vinculo ativo', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_church_admin(church_id))', t || ': insercao por admin', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_church_admin(church_id)) with check (public.is_church_admin(church_id))', t || ': edicao por admin', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_church_admin(church_id))', t || ': exclusao por admin', t);
  end loop;
end $$;

create policy "patrimonio_pending_changes: so admin da igreja" on public.patrimonio_pending_changes
  for all to authenticated using (public.is_church_admin(church_id)) with check (public.is_church_admin(church_id));

revoke truncate on public.patrimonio, public.patrimonio_manutencoes, public.patrimonio_movimentacoes, public.patrimonio_pending_changes from authenticated;
