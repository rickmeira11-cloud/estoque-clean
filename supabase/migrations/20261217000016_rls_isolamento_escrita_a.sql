-- Migration A (varredura de politicas de escrita): fecha escrita entre igrejas e escrita por qualquer membro.
-- Antes:
--   locations insert/update: so auth.uid() is not null (qualquer logado, de qualquer igreja);
--   ministry_schedule_members insert/update: so papel, sem igreja;
--   events, product_categories, recurring_events (FOR ALL), audit_log insert, product_locations (FOR ALL, public):
--     qualquer vinculo (profiles.church_id UNION user_churches, sem is_active), sem papel;
--   Store (sessao): store_sale_items insert; store_commission_tiers, store_commissions, store_sales_goals,
--     store_product_variants insert/update/delete: so profiles.church_id, sem papel. O Poiema Store escreve nelas
--     com service_role (createAdminClient), entao as politicas de sessao nao sao usadas e sao removidas.
-- Agora:
--   leitura de events/product_categories/recurring_events/product_locations: is_church_member (vinculo e perfil ativos);
--   escrita: is_church_admin (events, product_categories, recurring_events, locations) ou is_church_operator
--   (product_locations e ministry_schedule_members, que o estoque/escalas operam);
--   audit_log insert: is_church_member(church_id).
--   locations_select e demais politicas de leitura nao mudam.
--
-- ROLLBACK (recria o estado anterior):
--   drop das politicas novas abaixo e:
--   create policy locations_insert on locations for insert to public with check (auth.uid() is not null);
--   create policy locations_update on locations for update to public using (auth.uid() is not null);
--   create policy schedule_members_insert on ministry_schedule_members for insert to public with check ((select role from get_my_profile()) = any (array['super_admin','admin','operator']));
--   create policy schedule_members_update on ministry_schedule_members for update to public using ((select role from get_my_profile()) = any (array['super_admin','admin','operator']));
--   create policy events_church on events for all to authenticated using (church_id in (select church_id from profiles where id=auth.uid() union select church_id from user_churches where user_id=auth.uid())) with check (<mesmo>);
--   (idem categories_church em product_categories e recurring_church em recurring_events)
--   create policy product_locations_all on product_locations for all to public using (church_id = (select church_id from get_my_profile()) or (select role from get_my_profile()) = 'super_admin');
--   create policy audit_insert_own_church on audit_log for insert to public with check (<church_id in profiles ∪ user_churches>);
--   Store: recriar insert/update/delete_own_church (store_commission_tiers, store_commissions, store_sales_goals; using/with check church_id = (select church_id from profiles where id=auth.uid())),
--          variants_insert/update/delete (church_id = (select church_id from get_my_profile())), store_items_insert (papel em super_admin/admin/operator).
--   drop function public.is_church_operator(uuid);

create or replace function public.is_church_operator(p_church uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.user_churches uc join public.profiles p on p.id = uc.user_id
    where uc.user_id = auth.uid() and uc.church_id = p_church and uc.is_active and p.is_active
      and p.role in ('admin', 'super_admin', 'operator')
  );
$$;
revoke all on function public.is_church_operator(uuid) from public, anon;
grant execute on function public.is_church_operator(uuid) to authenticated, service_role;

-- locations
drop policy if exists locations_insert on public.locations;
drop policy if exists locations_update on public.locations;
create policy "locations: insercao por admin" on public.locations for insert to authenticated with check (public.is_church_admin(church_id));
create policy "locations: edicao por admin" on public.locations for update to authenticated using (public.is_church_admin(church_id)) with check (public.is_church_admin(church_id));

-- escalas: o membro da escala herda a igreja da escala
drop policy if exists schedule_members_insert on public.ministry_schedule_members;
drop policy if exists schedule_members_update on public.ministry_schedule_members;
create policy "schedule_members: insercao por operador" on public.ministry_schedule_members for insert to authenticated
  with check (exists (select 1 from public.ministry_schedules s where s.id = schedule_id and public.is_church_operator(s.church_id)));
create policy "schedule_members: edicao por operador" on public.ministry_schedule_members for update to authenticated
  using (exists (select 1 from public.ministry_schedules s where s.id = schedule_id and public.is_church_operator(s.church_id)))
  with check (exists (select 1 from public.ministry_schedules s where s.id = schedule_id and public.is_church_operator(s.church_id)));

-- tabelas FOR ALL: leitura por vinculo ativo, escrita so admin
do $$
declare r record;
begin
  for r in select * from (values ('events','events_church'), ('product_categories','categories_church'), ('recurring_events','recurring_church')) v(t, p) loop
    execute format('drop policy if exists %I on public.%I', r.p, r.t);
    execute format('create policy %I on public.%I for select to authenticated using (public.is_church_member(church_id))', r.t || ': leitura por vinculo ativo', r.t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.is_church_admin(church_id))', r.t || ': insercao por admin', r.t);
    execute format('create policy %I on public.%I for update to authenticated using (public.is_church_admin(church_id)) with check (public.is_church_admin(church_id))', r.t || ': edicao por admin', r.t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.is_church_admin(church_id))', r.t || ': exclusao por admin', r.t);
  end loop;
end $$;

-- product_locations: leitura por vinculo ativo, escrita por operador (o estoque grava aqui)
drop policy if exists product_locations_all on public.product_locations;
create policy "product_locations: leitura por vinculo ativo" on public.product_locations for select to authenticated using (public.is_church_member(church_id));
create policy "product_locations: insercao por operador" on public.product_locations for insert to authenticated with check (public.is_church_operator(church_id));
create policy "product_locations: edicao por operador" on public.product_locations for update to authenticated using (public.is_church_operator(church_id)) with check (public.is_church_operator(church_id));
create policy "product_locations: exclusao por operador" on public.product_locations for delete to authenticated using (public.is_church_operator(church_id));

-- audit_log
drop policy if exists audit_insert_own_church on public.audit_log;
create policy "audit_log: insercao por vinculo ativo" on public.audit_log for insert to authenticated with check (public.is_church_member(church_id));

-- Store: politicas de escrita de sessao nao usadas (o Store escreve com service_role)
drop policy if exists store_items_insert on public.store_sale_items;
drop policy if exists insert_own_church on public.store_commission_tiers;
drop policy if exists update_own_church on public.store_commission_tiers;
drop policy if exists delete_own_church on public.store_commission_tiers;
drop policy if exists insert_own_church on public.store_commissions;
drop policy if exists update_own_church on public.store_commissions;
drop policy if exists delete_own_church on public.store_commissions;
drop policy if exists insert_own_church on public.store_sales_goals;
drop policy if exists update_own_church on public.store_sales_goals;
drop policy if exists delete_own_church on public.store_sales_goals;
drop policy if exists variants_insert on public.store_product_variants;
drop policy if exists variants_update on public.store_product_variants;
drop policy if exists variants_delete on public.store_product_variants;
