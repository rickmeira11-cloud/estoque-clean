-- Teste das migrations 20261229000001_audit_log_primary_key e 20261229000003_indices_fk_app.
-- Roda no banco real e TUDO e desfeito (raise exception no fim). Cole as duas migrations antes deste bloco, na mesma execucao.
-- Resultado esperado DEPOIS: tudo PASS. ANTES: pk_audit_log, id_nao_nulo e fk_sem_indice dao FAIL.
do $t$
declare out text := ''; n int; pk text; nn text;
begin
  select string_agg(a.attname, ',') into pk from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
   where c.conrelid = 'public.audit_log'::regclass and c.contype = 'p';
  out := out || ' pk_audit_log=' || case when pk = 'id' then 'PASS' else 'FAIL(' || coalesce(pk,'sem pk') || ')' end;
  select attnotnull::text into nn from pg_attribute where attrelid = 'public.audit_log'::regclass and attname = 'id';
  out := out || ' id_nao_nulo=' || case when nn = 'true' then 'PASS' else 'FAIL' end;
  begin
    insert into public.audit_log (id, description) select id, 'duplicada example.invalid' from public.audit_log limit 1;
    out := out || ' pk_barra_duplicada=FAIL';
  exception when unique_violation then out := out || ' pk_barra_duplicada=PASS'; end;
  -- default continua gerando id
  insert into public.audit_log (description) values ('teste example.invalid');
  select count(*) into n from public.audit_log where description = 'teste example.invalid' and id is not null;
  out := out || ' default_gera_id=' || case when n = 1 then 'PASS' else 'FAIL' end;

  -- toda FK fora de store_* tem indice cobrindo as colunas na ordem
  select count(*) into n from pg_constraint c
   where c.contype = 'f' and c.connamespace = 'public'::regnamespace and c.conrelid::regclass::text not like 'store\_%'
     and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and (i.indkey::int2[])[0:cardinality(c.conkey)-1] = c.conkey);
  out := out || ' fk_sem_indice=' || case when n = 0 then 'PASS' else 'FAIL(' || n || ')' end;
  raise exception 'RESULTADO:%', out;
end $t$;
