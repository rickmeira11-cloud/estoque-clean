-- Teste (rollback) da migration 20261230000006: o relatorio de 2ou+ mostra o nome do grupo, sem vazar mais nada.
-- Rodar em um unico bloco, com a migration colada antes. Termina em raise exception 'RESULTADO:...'.
do $t$
declare
  c1 uuid; c2 uuid; m1 uuid; m2 uuid; g1 uuid; g2 uuid; g3 uuid; j jsonb; out text := '';
begin
  insert into churches (name) values ('TESTE gn A') returning id into c1;
  insert into churches (name) values ('TESTE gn B') returning id into c2;
  insert into members (church_id, full_name, phone, email) values (c1, 'TESTE Pessoa X', '99999-9999', 'x@example.invalid') returning id into m1;
  insert into members (church_id, full_name) values (c1, 'TESTE Pessoa Y') returning id into m2;
  insert into small_groups (church_id, name, weekday, time) values (c1, 'TESTE Casa Alfa', 'domingo', '19:00') returning id into g1;
  insert into small_groups (church_id, name, weekday, time) values (c1, 'TESTE Casa Beta', 'sexta', '20:00') returning id into g2;
  insert into small_groups (church_id, name, weekday, time) values (c1, '   ', 'sabado', '18:00') returning id into g3;
  insert into small_groups (church_id, name, weekday, time) values (c2, 'TESTE Casa Outra Igreja', 'sabado', '18:00');
  insert into small_group_members (small_group_id, member_id, role) values (g1, m1, 'leader'), (g1, m2, 'member'), (g2, m2, 'member');
  j := public.relatorio_igreja_grupos(c1);
  out := out || ' nomes_e_ordem=' || case when (j->'por_grupo')::text =
    '[{"nome": "TESTE Casa Alfa", "valor": 2}, {"nome": "TESTE Casa Beta", "valor": 1}, {"nome": "2ou+ 3", "valor": 0}]' then 'PASS' else 'FAIL(' || (j->'por_grupo')::text || ')' end;
  out := out || ' totais=' || case when j#>>'{totais,ativos}' = '3' and j#>>'{totais,membros_em_grupos}' = '2' then 'PASS' else 'FAIL' end;
  out := out || ' sem_vazar_pessoa=' || case when j::text ~ 'TESTE Pessoa|99999|example.invalid|@' then 'FAIL' else 'PASS' end;
  out := out || ' outra_igreja_isolada=' || case when j::text like '%Outra Igreja%' then 'FAIL' else 'PASS' end;
  out := out || ' sem_execute_anon=' || case when has_function_privilege('anon', 'public.relatorio_igreja_grupos(uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.relatorio_igreja_grupos(uuid)', 'execute') then 'FAIL' else 'PASS' end;
  raise exception 'RESULTADO:%', out;
end $t$;
