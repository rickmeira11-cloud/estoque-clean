-- Revoga EXECUTE de PUBLIC e anon nas funcoes do schema public e concede so a quem precisa.
-- Grupos: (a) politica/app logado -> authenticated + service_role; (b) estoque -> authenticated + service_role
-- (RLS continua valendo: nao sao SECURITY DEFINER); (c) gatilhos -> sem grant (EXECUTE so e conferido na criacao do gatilho).
-- NAO alterado: unaccent(text), unaccent(regdictionary,text), unaccent_init, unaccent_lexize (dono supabase_admin; o postgres
-- nao consegue revogar). Sao funcoes puras de normalizacao de texto, sem dado nem escrita. Pendencia documentada.
-- Pendencia resolvida: as 3 funcoes de gatilho orfas (profiles_user_number_setter, set_church_id, update_stock) foram removidas na 20261217000021_remove_funcoes_orfas.sql.
-- (A lista abaixo continua citando os nomes: numa recriacao do zero elas ainda existem nesta etapa e so saem na 000021.)
--
-- ROLLBACK (volta ao estado anterior, EXECUTE para todos):
--   grant execute on function <cada funcao abaixo> to public, anon, authenticated, service_role;

do $$
declare f text;
begin
  -- (a) + (b): sem anon/public, com authenticated + service_role
  for f in select unnest(array[
    'public.get_my_profile()','public.get_my_church_id()','public.get_my_role()','public.get_my_church()','public.is_admin()',
    'public.decrement_stock(uuid,integer)','public.increment_stock(uuid,integer)'
  ]) loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
  -- generate_random_user_number: so chamada por funcao de gatilho orfa
  revoke all on function public.generate_random_user_number() from public, anon;
  grant execute on function public.generate_random_user_number() to service_role;
  -- (c) gatilhos: so revoke
  for f in select unnest(array[
    'fn_audit_stock_movement','fn_check_stock_balance','fn_update_last_purchase_value','fn_update_product_quantity',
    'generate_account_number','generate_entry_number','generate_financial_number','generate_order_number','generate_product_number',
    'handle_new_user','profiles_user_number_setter','protect_profile_privileges','rls_auto_enable','set_church_id',
    'set_product_location_updated_at','set_updated_at','update_product_quantity','update_sale_total','update_stock',
    'update_store_product_quantity'
  ]) loop
    execute format('revoke all on function public.%I() from public, anon', f);
  end loop;
end $$;
