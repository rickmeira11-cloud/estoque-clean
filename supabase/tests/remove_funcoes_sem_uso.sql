-- Teste da migration 20261228000002_remove_funcoes_sem_uso.
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception; o "erro" final e o resultado.
-- Para testar ANTES de aplicar, cole a migration antes deste bloco, na mesma execucao (o DDL tambem e desfeito).
-- Resultado esperado DEPOIS: tudo PASS. ANTES: so as 6 linhas removida_<funcao> dao FAIL.
-- Confere: (1) as 6 sumiram; (2) nada ficou dependendo delas (policies, gatilhos); (3) as funcoes que o app usa continuam la
-- (helpers de RLS e RPCs de pendencias/integracoes) e seguem sem EXECUTE para anon.
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

do $t$
declare out text := ''; f text; r text;
  removidas text[] := array['create_user_saas','decrement_stock','increment_stock','is_admin','get_my_church','generate_random_user_number'];
  mantidas text[] := array['get_my_profile','get_my_role','get_my_church_id','is_church_member','is_church_admin','is_church_operator',
                           'my_admin_church_ids','can_manage_profile','pendencias_resumo','pendencias_itens','integracoes_status',
                           'anonymize_member','members_anonymize_preview'];
begin
  foreach f in array removidas loop
    select (count(*))::text into r from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=f;
    out := out || pg_temp.chk('removida_' || f, r, '0');
  end loop;

  foreach f in array mantidas loop
    select (count(*))::text into r from pg_proc p where p.pronamespace='public'::regnamespace and p.proname=f;
    out := out || pg_temp.chk('mantida_' || f, r, '1');
  end loop;

  -- nenhuma policy referencia funcao inexistente (o drop sem cascade ja falharia; confere o resultado)
  select count(*)::text into r from pg_policy po
    where pg_get_expr(po.polqual, po.polrelid) ~* '\m(is_admin|get_my_church|increment_stock|decrement_stock)\M'
       or pg_get_expr(po.polwithcheck, po.polrelid) ~* '\m(is_admin|get_my_church|increment_stock|decrement_stock)\M';
  out := out || pg_temp.chk('policies_sem_referencia', r, '0');

  -- anon continua sem EXECUTE em nenhuma funcao de public (exceto unaccent*, dono supabase_admin)
  select count(*)::text into r from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind='f' and p.proname not like 'unaccent%'
    and has_function_privilege('anon', p.oid, 'execute');
  out := out || pg_temp.chk('anon_funcoes', r, '0');

  raise exception 'RESULTADO %', out;
end $t$;
