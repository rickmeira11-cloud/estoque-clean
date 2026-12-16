-- authenticated tinha TRUNCATE, TRIGGER e REFERENCES em ~50 tabelas/views de public (grants excessivos).
-- TRUNCATE nao passa pela RLS; TRIGGER e REFERENCES permitem criar gatilhos/chaves estrangeiras em tabela alheia
-- (so por conexao direta ao banco; o PostgREST nao expoe). O app so usa select/insert/update/delete.
-- service_role e postgres nao sao afetados. Repete-se de proposito para as 4 tabelas de patrimonio (migration 14).
--
-- ROLLBACK:
--   grant truncate, trigger, references on <tabela> to authenticated;   -- cada tabela/view de public que tinha (51 na data)

do $$
declare r record;
begin
  for r in select c.oid::regclass as rel from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v','m')
             and (has_table_privilege('authenticated', c.oid, 'truncate') or has_table_privilege('authenticated', c.oid, 'trigger') or has_table_privilege('authenticated', c.oid, 'references'))
  loop
    execute format('revoke truncate, trigger, references on %s from authenticated', r.rel);
  end loop;
end $$;
