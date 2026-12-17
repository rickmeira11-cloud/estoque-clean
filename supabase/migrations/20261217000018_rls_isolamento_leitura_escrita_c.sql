-- Migration C (varredura de politicas): padroniza leitura/escrita por vinculo ATIVO e papel.
-- Antes: politicas com get_my_profile().church_id (uma igreja so, a do perfil), ou user_churches/profiles sem is_active,
--   ou papel sem igreja, quase todas TO public:
--   locations_select, audit_select_own_church, store_commissions/store_sales_goals select_own_church (profiles.church_id);
--   churches_select/insert/update; products_select/insert/update/delete (insert/update sem papel; delete sem igreja);
--   stock_movements_select/insert; ministry_schedules schedules_select (publicada = QUALQUER igreja)/insert/update;
--   ministries_select/ministries_write; physical_inventories(+items) (profiles UNION user_churches, sem papel);
--   event_types, event_type_fields, event_attachments, event_field_members, event_field_values, small_groups, small_group_members
--   (user_churches ativo + papel lido de profiles sem is_active).
-- Agora (todas TO authenticated):
--   LEITURA: is_church_member(church_id) (vinculo e perfil ativos); super_admin continua lendo todas as igrejas onde ja lia
--     (locations, churches, products, stock_movements, ministry_schedules, ministries).
--   ESCRITA: is_church_admin: churches (update), ministries, event_types/_fields/attachments/field_members/field_values,
--     small_groups(+members), products delete.   is_church_operator: products insert/update, stock_movements insert,
--     ministry_schedules insert/update, physical_inventories(+items) insert/update (estoque e escalas sao operados por operator).
--   churches insert: so super_admin ativo.   ministry_schedules: escala publicada so e lida por quem tem vinculo com a igreja.
--   Efeito colateral bom: quem tem 2 igrejas passa a ler as duas (antes so a do profiles.church_id), como a troca de igreja do app espera.
--
-- ROLLBACK: dropar as politicas criadas aqui e recriar as antigas (nomes iguais, TO public salvo indicacao):
--   locations_select: using (church_id = (select church_id from get_my_profile()) or (select role from get_my_profile()) = 'super_admin')
--   audit_select_own_church: using (church_id in (select church_id from profiles where id=auth.uid() union select church_id from user_churches where user_id=auth.uid()))
--   store_commissions/store_sales_goals "select_own_church": using (church_id = (select church_id from profiles where id=auth.uid()))
--   churches_select: using (id = (select church_id from get_my_profile()) or (select role from get_my_profile()) = 'super_admin')
--   churches_insert: with check ((select role from get_my_profile()) = 'super_admin')
--   churches_update: using ((select role from get_my_profile()) = 'super_admin' or (id = (select church_id from get_my_profile()) and (select role from get_my_profile()) = 'admin'))
--   products_select/products_update: using (church_id = (select church_id from get_my_profile()) or (select role from get_my_profile()) = 'super_admin')
--   products_insert: with check (idem);  products_delete: using ((select role from get_my_profile()) = any (array['super_admin','admin']))
--   movements_select: como products_select;  movements_insert: with check (church_id = (select church_id from get_my_profile()) and (select role from get_my_profile()) = any (array['super_admin','admin','operator']))
--   schedules_select: using (is_published = true or (select role from get_my_profile()) = any (array['super_admin','admin','operator']))
--   schedules_insert (with check) / schedules_update (using): (select role from get_my_profile()) = any (array['super_admin','admin','operator']) and church_id = (select church_id from get_my_profile())
--   ministries_select (authenticated): using (church_id in (select uc.church_id from user_churches uc where uc.user_id=auth.uid() and uc.is_active) or (select role from get_my_profile()) = 'super_admin')
--   ministries_write (ALL, authenticated): using/with check ((select role from get_my_profile()) = 'super_admin' or ((select role from get_my_profile()) = 'admin' and church_id in (select uc.church_id from user_churches uc where uc.user_id=auth.uid() and uc.is_active)))
--   phys_inv_select/insert/update (authenticated): church_id in (select church_id from profiles where id=auth.uid() union select church_id from user_churches where user_id=auth.uid());
--     phys_inv_items_select/insert/update: inventory_id in (select id from physical_inventories where <mesma condicao>)
--   event_types_select: church_id in (select church_id from user_churches where user_id=auth.uid() and is_active);
--     event_types_insert/update/delete: church_id = (select church_id from get_my_profile()) and (select role from get_my_profile()) = any (array['admin','super_admin'])
--   event_type_fields / event_attachments / event_field_members / event_field_values / small_groups / small_group_members:
--     select: pai com church_id in (select church_id from user_churches where user_id=auth.uid() and is_active);
--     escrita: o mesmo E exists (select 1 from profiles where id=auth.uid() and role = any (array['admin','super_admin'])).

-- ---------- leituras que usavam profiles.church_id ----------
drop policy if exists locations_select on public.locations;
create policy locations_select on public.locations for select to authenticated
  using (public.is_church_member(church_id) or (select public.get_my_role()) = 'super_admin');

drop policy if exists audit_select_own_church on public.audit_log;
create policy audit_select_own_church on public.audit_log for select to authenticated
  using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_commissions;
create policy select_own_church on public.store_commissions for select to authenticated
  using (public.is_church_member(church_id));
drop policy if exists select_own_church on public.store_sales_goals;
create policy select_own_church on public.store_sales_goals for select to authenticated
  using (public.is_church_member(church_id));

-- ---------- churches ----------
drop policy if exists churches_select on public.churches;
drop policy if exists churches_insert on public.churches;
drop policy if exists churches_update on public.churches;
create policy churches_select on public.churches for select to authenticated
  using (public.is_church_member(id) or (select public.get_my_role()) = 'super_admin');
create policy churches_insert on public.churches for insert to authenticated
  with check ((select public.get_my_role()) = 'super_admin');
create policy churches_update on public.churches for update to authenticated
  using (public.is_church_admin(id) or (select public.get_my_role()) = 'super_admin')
  with check (public.is_church_admin(id) or (select public.get_my_role()) = 'super_admin');

-- ---------- products / stock_movements ----------
drop policy if exists products_select on public.products;
drop policy if exists products_insert on public.products;
drop policy if exists products_update on public.products;
drop policy if exists products_delete on public.products;
create policy products_select on public.products for select to authenticated
  using (public.is_church_member(church_id) or (select public.get_my_role()) = 'super_admin');
create policy products_insert on public.products for insert to authenticated
  with check (public.is_church_operator(church_id) or (select public.get_my_role()) = 'super_admin');
create policy products_update on public.products for update to authenticated
  using (public.is_church_operator(church_id) or (select public.get_my_role()) = 'super_admin')
  with check (public.is_church_operator(church_id) or (select public.get_my_role()) = 'super_admin');
create policy products_delete on public.products for delete to authenticated
  using (public.is_church_admin(church_id) or (select public.get_my_role()) = 'super_admin');

drop policy if exists movements_select on public.stock_movements;
drop policy if exists movements_insert on public.stock_movements;
create policy movements_select on public.stock_movements for select to authenticated
  using (public.is_church_member(church_id) or (select public.get_my_role()) = 'super_admin');
create policy movements_insert on public.stock_movements for insert to authenticated
  with check (public.is_church_operator(church_id));

-- ---------- escalas e ministerios ----------
drop policy if exists schedules_select on public.ministry_schedules;
drop policy if exists schedules_insert on public.ministry_schedules;
drop policy if exists schedules_update on public.ministry_schedules;
create policy schedules_select on public.ministry_schedules for select to authenticated
  using (public.is_church_operator(church_id)
         or (is_published = true and public.is_church_member(church_id))
         or (select public.get_my_role()) = 'super_admin');
create policy schedules_insert on public.ministry_schedules for insert to authenticated
  with check (public.is_church_operator(church_id));
create policy schedules_update on public.ministry_schedules for update to authenticated
  using (public.is_church_operator(church_id)) with check (public.is_church_operator(church_id));

drop policy if exists ministries_select on public.ministries;
drop policy if exists ministries_write on public.ministries;
create policy ministries_select on public.ministries for select to authenticated
  using (public.is_church_member(church_id) or (select public.get_my_role()) = 'super_admin');
create policy ministries_write on public.ministries for all to authenticated
  using (public.is_church_admin(church_id) or (select public.get_my_role()) = 'super_admin')
  with check (public.is_church_admin(church_id) or (select public.get_my_role()) = 'super_admin');

-- ---------- inventario fisico ----------
drop policy if exists phys_inv_select on public.physical_inventories;
drop policy if exists phys_inv_insert on public.physical_inventories;
drop policy if exists phys_inv_update on public.physical_inventories;
create policy phys_inv_select on public.physical_inventories for select to authenticated using (public.is_church_member(church_id));
create policy phys_inv_insert on public.physical_inventories for insert to authenticated with check (public.is_church_operator(church_id));
create policy phys_inv_update on public.physical_inventories for update to authenticated
  using (public.is_church_operator(church_id)) with check (public.is_church_operator(church_id));

drop policy if exists phys_inv_items_select on public.physical_inventory_items;
drop policy if exists phys_inv_items_insert on public.physical_inventory_items;
drop policy if exists phys_inv_items_update on public.physical_inventory_items;
create policy phys_inv_items_select on public.physical_inventory_items for select to authenticated
  using (exists (select 1 from public.physical_inventories i where i.id = inventory_id and public.is_church_member(i.church_id)));
create policy phys_inv_items_insert on public.physical_inventory_items for insert to authenticated
  with check (exists (select 1 from public.physical_inventories i where i.id = inventory_id and public.is_church_operator(i.church_id)));
create policy phys_inv_items_update on public.physical_inventory_items for update to authenticated
  using (exists (select 1 from public.physical_inventories i where i.id = inventory_id and public.is_church_operator(i.church_id)))
  with check (exists (select 1 from public.physical_inventories i where i.id = inventory_id and public.is_church_operator(i.church_id)));

-- ---------- eventos (tipos, campos, anexos, valores) ----------
drop policy if exists event_types_select on public.event_types;
drop policy if exists event_types_insert on public.event_types;
drop policy if exists event_types_update on public.event_types;
drop policy if exists event_types_delete on public.event_types;
create policy event_types_select on public.event_types for select to authenticated using (public.is_church_member(church_id));
create policy event_types_insert on public.event_types for insert to authenticated with check (public.is_church_admin(church_id));
create policy event_types_update on public.event_types for update to authenticated
  using (public.is_church_admin(church_id)) with check (public.is_church_admin(church_id));
create policy event_types_delete on public.event_types for delete to authenticated using (public.is_church_admin(church_id));

drop policy if exists event_type_fields_select on public.event_type_fields;
drop policy if exists event_type_fields_insert on public.event_type_fields;
drop policy if exists event_type_fields_update on public.event_type_fields;
create policy event_type_fields_select on public.event_type_fields for select to authenticated
  using (exists (select 1 from public.event_types t where t.id = event_type_id and public.is_church_member(t.church_id)));
create policy event_type_fields_insert on public.event_type_fields for insert to authenticated
  with check (exists (select 1 from public.event_types t where t.id = event_type_id and public.is_church_admin(t.church_id)));
create policy event_type_fields_update on public.event_type_fields for update to authenticated
  using (exists (select 1 from public.event_types t where t.id = event_type_id and public.is_church_admin(t.church_id)))
  with check (exists (select 1 from public.event_types t where t.id = event_type_id and public.is_church_admin(t.church_id)));

drop policy if exists event_attachments_select on public.event_attachments;
drop policy if exists event_attachments_insert on public.event_attachments;
drop policy if exists event_attachments_delete on public.event_attachments;
create policy event_attachments_select on public.event_attachments for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_church_member(e.church_id)));
create policy event_attachments_insert on public.event_attachments for insert to authenticated
  with check (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)));
create policy event_attachments_delete on public.event_attachments for delete to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)));

drop policy if exists event_field_members_select on public.event_field_members;
drop policy if exists event_field_members_insert on public.event_field_members;
drop policy if exists event_field_members_delete on public.event_field_members;
create policy event_field_members_select on public.event_field_members for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_church_member(e.church_id)));
create policy event_field_members_insert on public.event_field_members for insert to authenticated
  with check (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)));
create policy event_field_members_delete on public.event_field_members for delete to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)));

drop policy if exists event_field_values_select on public.event_field_values;
drop policy if exists event_field_values_insert on public.event_field_values;
drop policy if exists event_field_values_update on public.event_field_values;
drop policy if exists event_field_values_delete on public.event_field_values;
create policy event_field_values_select on public.event_field_values for select to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_church_member(e.church_id)));
create policy event_field_values_insert on public.event_field_values for insert to authenticated
  with check (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)));
create policy event_field_values_update on public.event_field_values for update to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)))
  with check (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)));
create policy event_field_values_delete on public.event_field_values for delete to authenticated
  using (exists (select 1 from public.events e where e.id = event_id and public.is_church_admin(e.church_id)));

-- ---------- grupos pequenos ----------
drop policy if exists small_groups_select on public.small_groups;
drop policy if exists small_groups_insert on public.small_groups;
drop policy if exists small_groups_update on public.small_groups;
drop policy if exists small_groups_delete on public.small_groups;
create policy small_groups_select on public.small_groups for select to authenticated using (public.is_church_member(church_id));
create policy small_groups_insert on public.small_groups for insert to authenticated with check (public.is_church_admin(church_id));
create policy small_groups_update on public.small_groups for update to authenticated
  using (public.is_church_admin(church_id)) with check (public.is_church_admin(church_id));
create policy small_groups_delete on public.small_groups for delete to authenticated using (public.is_church_admin(church_id));

drop policy if exists small_group_members_select on public.small_group_members;
drop policy if exists small_group_members_insert on public.small_group_members;
drop policy if exists small_group_members_delete on public.small_group_members;
create policy small_group_members_select on public.small_group_members for select to authenticated
  using (exists (select 1 from public.small_groups g where g.id = small_group_id and public.is_church_member(g.church_id)));
create policy small_group_members_insert on public.small_group_members for insert to authenticated
  with check (exists (select 1 from public.small_groups g where g.id = small_group_id and public.is_church_admin(g.church_id)));
create policy small_group_members_delete on public.small_group_members for delete to authenticated
  using (exists (select 1 from public.small_groups g where g.id = small_group_id and public.is_church_admin(g.church_id)));
