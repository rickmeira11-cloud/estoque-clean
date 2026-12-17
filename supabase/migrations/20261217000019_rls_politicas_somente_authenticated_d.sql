-- Migration D (varredura de politicas): nenhuma politica fica TO public; todas passam a TO authenticated.
-- Antes: 35 politicas em role public (members x2, ministry_schedule_members select, store_account_movements, store_accounts,
--   store_card_brands, store_card_rates, store_cash_closing, store_cash_movements, store_cash_sessions, store_commission_tiers,
--   store_order_items, store_orders x3, store_payable_items, store_payables, store_people, store_product_images,
--   store_product_variants, store_products x4, store_receivable_items, store_receivables, store_return_items, store_returns,
--   store_sale_installments, store_sale_items, store_sales x2, store_settings, store_stock_entries, store_stock_entry_items).
--   anon ja nao tem privilegio nenhum nas tabelas (revogado antes), entao a mudanca e defesa em profundidade: se um GRANT
--   a anon voltar por engano, essas politicas nao passam a valer para ele. As condicoes NAO mudam.
-- Efeito: a politica "members: escrita apenas service_role" (auth.role() = 'service_role') passa a valer so para authenticated,
--   onde e sempre falsa; service_role ignora RLS (BYPASSRLS), entao a escrita pelo service_role continua igual.
--
-- ROLLBACK: para cada politica alterada aqui, alter policy "<nome>" on public.<tabela> to public;
--   (a lista e a de cima; para conferir o que foi alterado, a migration so mexe em politicas que estavam com roles = {public}).

do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and 'public' = any(roles)
  loop
    execute format('alter policy %I on %I.%I to authenticated', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;
