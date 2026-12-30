-- Teste da migration 20261230000001_unaccent_para_extensions.
-- Roda no banco real e TUDO e desfeito (raise exception no fim). Cole a migration antes deste bloco, na mesma execucao.
-- Resultado esperado DEPOIS: tudo PASS. ANTES: ext_em_extensions e sem_funcao_em_public dao FAIL.
do $t$
declare out text := ''; n int; sch text; r text;
begin
  select n.nspname into sch from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'unaccent';
  out := out || ' ext_em_extensions=' || case when sch = 'extensions' then 'PASS' else 'FAIL(' || coalesce(sch,'ausente') || ')' end;
  select count(*) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'unaccent%';
  out := out || ' sem_funcao_em_public=' || case when n = 0 then 'PASS' else 'FAIL(' || n || ')' end;
  select count(*) into n from pg_proc p where p.pronamespace = 'extensions'::regnamespace and p.proname like 'unaccent%';
  out := out || ' funcoes_em_extensions=' || case when n >= 4 then 'PASS' else 'FAIL(' || n || ')' end;
  begin
    execute $q$select extensions.unaccent('ação ÉÇ')$q$ into r;
    out := out || ' unaccent_funciona=' || case when r = 'acao EC' then 'PASS' else 'FAIL(' || r || ')' end;
  exception when others then out := out || ' unaccent_funciona=FAIL(' || sqlerrm || ')'; end;
  raise exception 'RESULTADO:%', out;
end $t$;
