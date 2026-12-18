-- Migration E: politicas das tabelas store_* passam a usar is_church_member/operator/admin
-- (vinculo ativo em user_churches + perfil ativo), sem get_my_profile() / profiles.church_id
-- e sem excecao por role super_admin (o super_admin tem vinculo ativo nas 3 igrejas).
-- Leitura: is_church_member | INSERT/UPDATE: is_church_operator | DELETE: is_church_admin.
-- Politicas service_role_all, store_banks.select_all (lista global de bancos), store_commissions e
-- store_sales_goals (ja usam is_church_member) nao mudam.
-- Rollback: recriar as politicas antigas (select_own_church = church_id = (select church_id from get_my_profile());
-- orders/products/sales conforme definicao anterior com role in (super_admin,admin,operator)).

drop policy if exists select_own_church on public.store_account_movements;
create policy select_own_church on public.store_account_movements for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_accounts;
create policy select_own_church on public.store_accounts for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_card_brands;
create policy select_own_church on public.store_card_brands for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_card_rates;
create policy select_own_church on public.store_card_rates for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_cash_closing;
create policy select_own_church on public.store_cash_closing for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_cash_movements;
create policy select_own_church on public.store_cash_movements for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_cash_sessions;
create policy select_own_church on public.store_cash_sessions for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_order_items;
create policy select_own_church on public.store_order_items for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_payable_items;
create policy select_own_church on public.store_payable_items for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_payables;
create policy select_own_church on public.store_payables for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_people;
create policy select_own_church on public.store_people for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_settings;
create policy select_own_church on public.store_settings for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_stock_entries;
create policy select_own_church on public.store_stock_entries for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_stock_entry_items;
create policy select_own_church on public.store_stock_entry_items for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_receivable_items;
create policy select_own_church on public.store_receivable_items for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_receivables;
create policy select_own_church on public.store_receivables for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_commission_tiers;
create policy select_own_church on public.store_commission_tiers for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_return_items;
create policy select_own_church on public.store_return_items for select to authenticated using (public.is_church_member(church_id));

drop policy if exists select_own_church on public.store_returns;
create policy select_own_church on public.store_returns for select to authenticated using (public.is_church_member(church_id));

drop policy if exists images_select on public.store_product_images;
create policy images_select on public.store_product_images for select to authenticated using (public.is_church_member(church_id));

drop policy if exists variants_select on public.store_product_variants;
create policy variants_select on public.store_product_variants for select to authenticated using (public.is_church_member(church_id));

drop policy if exists installments_select on public.store_sale_installments;
create policy installments_select on public.store_sale_installments for select to authenticated using (public.is_church_member(church_id));

drop policy if exists store_items_select on public.store_sale_items;
create policy store_items_select on public.store_sale_items for select to authenticated using (exists (select 1 from public.store_sales s where s.id = store_sale_items.sale_id and public.is_church_member(s.church_id)));

drop policy if exists store_orders_select on public.store_orders;
create policy store_orders_select on public.store_orders for select to authenticated using (public.is_church_member(church_id));

drop policy if exists store_orders_insert on public.store_orders;
create policy store_orders_insert on public.store_orders for insert to authenticated with check (public.is_church_operator(church_id));

drop policy if exists store_orders_update on public.store_orders;
create policy store_orders_update on public.store_orders for update to authenticated using (public.is_church_operator(church_id)) with check (public.is_church_operator(church_id));

drop policy if exists store_products_select on public.store_products;
create policy store_products_select on public.store_products for select to authenticated using (public.is_church_member(church_id));

drop policy if exists store_products_insert on public.store_products;
create policy store_products_insert on public.store_products for insert to authenticated with check (public.is_church_operator(church_id));

drop policy if exists store_products_update on public.store_products;
create policy store_products_update on public.store_products for update to authenticated using (public.is_church_operator(church_id)) with check (public.is_church_operator(church_id));

drop policy if exists store_sales_select on public.store_sales;
create policy store_sales_select on public.store_sales for select to authenticated using (public.is_church_member(church_id));

drop policy if exists store_sales_insert on public.store_sales;
create policy store_sales_insert on public.store_sales for insert to authenticated with check (public.is_church_operator(church_id));

drop policy if exists store_products_delete on public.store_products;
create policy store_products_delete on public.store_products for delete to authenticated using (public.is_church_admin(church_id));
