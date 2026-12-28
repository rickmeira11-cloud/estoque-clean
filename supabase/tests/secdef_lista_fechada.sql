-- Trava de seguranca: toda funcao SECURITY DEFINER de public executavel por usuario logado (ou anon) precisa estar na lista aprovada.
-- Lista revisada em 28/12/2026 (12 funcoes): 7 helpers de RLS (as policies os chamam como o usuario, nao da para revogar) e 5 RPCs
-- que conferem a permissao por dentro. Se uma funcao nova aparecer aqui como NAO APROVADA, revise o corpo (usa auth.uid()? confere
-- papel/igreja? search_path fixo?) e so entao inclua o nome na lista abaixo, no mesmo commit da migration.
-- Roda no banco real; nada e gravado (so leitura) e termina com raise exception; o "erro" final e o resultado.
-- Esperado: tudo PASS. Referencia: migration 20261228000003_remove_get_my_church_id (antes dela, get_my_church_id aparece como NAO APROVADA).
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

do $t$
declare out text := ''; r text;
  aprovadas text[] := array[
    'anonymize_member','can_manage_profile','get_my_profile','get_my_role','integracoes_status','is_church_admin',
    'is_church_member','is_church_operator','members_anonymize_preview','my_admin_church_ids','pendencias_itens','pendencias_resumo'];
begin
  -- 1) nenhuma SECURITY DEFINER fora da lista pode ser executada por authenticated ou anon
  select coalesce(string_agg(p.proname, ',' order by p.proname), '') into r
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and p.prosecdef
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))
      and p.proname <> all (aprovadas);
  out := out || pg_temp.chk('nao_aprovadas', r, '');

  -- 2) anon nao executa nenhuma SECURITY DEFINER
  select count(*)::text into r from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef and has_function_privilege('anon', p.oid, 'execute');
  out := out || pg_temp.chk('anon_secdef', r, '0');

  -- 3) toda aprovada existe e tem search_path fixo (lista nao fica com nome morto nem funcao sem protecao)
  select coalesce(string_agg(a, ','), '') into r from unnest(aprovadas) a
    where not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = a and p.prosecdef
                      and exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%'));
  out := out || pg_temp.chk('aprovadas_sem_search_path_ou_inexistentes', r, '');

  raise exception 'RESULTADO %', out;
end $t$;
