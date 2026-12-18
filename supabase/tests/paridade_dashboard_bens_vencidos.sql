-- Paridade Dashboard x pendencias_base: "Bens com pendencia vencida" (manutencao e devolucao).
-- Tudo e desfeito (raise exception no fim). Compara a regra ANTIGA do Dashboard (replicada em SQL) com pendencias_itens
-- (faixa vencido) para um admin da BNU.
-- Regra antiga: manutencao = ultima manutencao de cada bem (date desc), bem ativo, next_maintenance_date < hoje;
--               devolucao  = TODA linha de movimentacao do tipo emprestimo cujo bem esta com status 'emprestado' e
--               expected_return_date < hoje (nao so a movimentacao mais recente).
-- Casos: bemA manutencao mais recente vencida (conta nos dois); bemB manutencao antiga vencida mas a mais recente no futuro (nenhum);
--   bemC inativo com manutencao vencida (nenhum); bemD emprestado DUAS vezes (emprestimo vencido hoje-10, devolucao, novo emprestimo
--   vencido hoje-2): DIVERGENCIA - a regra antiga lista o bem 2 vezes, a funcao 1 vez (so o emprestimo mais recente);
--   bemE emprestado com devolucao em hoje+3 (nenhum).
-- ESPERADO: old_manut=1 func_manut=1; old_dev=2 func_dev=1.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; adm uuid; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  a uuid; b uuid; c uuid; d uuid; e uuid; old_m int; old_d int; fn_m int; fn_d int; nomes text;
begin
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu order by p.id limit 1;
  insert into patrimonio(church_id,name,is_active) values (bnu,'TESTE par bemA manut vencida',true) returning id into a;
  insert into patrimonio(church_id,name,is_active) values (bnu,'TESTE par bemB manut antiga',true) returning id into b;
  insert into patrimonio(church_id,name,is_active) values (bnu,'TESTE par bemC inativo',false) returning id into c;
  insert into patrimonio(church_id,name,is_active,status) values (bnu,'TESTE par bemD emprestado 2x',true,'emprestado') returning id into d;
  insert into patrimonio(church_id,name,is_active,status) values (bnu,'TESTE par bemE emprestado no prazo',true,'emprestado') returning id into e;
  insert into patrimonio_manutencoes(church_id,patrimonio_id,date,description,next_maintenance_date,created_at) values
    (bnu,a,hoje-60,'TESTE par',hoje+10,now()-interval '60 days'), (bnu,a,hoje-30,'TESTE par',hoje-3,now()-interval '30 days'),
    (bnu,b,hoje-60,'TESTE par',hoje-20,now()-interval '60 days'), (bnu,b,hoje-30,'TESTE par',hoje+15,now()-interval '30 days'),
    (bnu,c,hoje-30,'TESTE par',hoje-5,now()-interval '30 days');
  insert into patrimonio_movimentacoes(church_id,patrimonio_id,type,expected_return_date,created_at) values
    (bnu,d,'emprestimo',hoje-10,now()-interval '20 days'), (bnu,d,'devolucao',null,now()-interval '15 days'), (bnu,d,'emprestimo',hoje-2,now()-interval '5 days'),
    (bnu,e,'emprestimo',hoje+3,now()-interval '2 days');

  -- regra antiga do Dashboard
  with u as (select distinct on (m.patrimonio_id) m.patrimonio_id, m.next_maintenance_date nd, pt.is_active from patrimonio_manutencoes m join patrimonio pt on pt.id=m.patrimonio_id where m.church_id=bnu order by m.patrimonio_id, m.date desc, m.created_at desc)
  select count(*) into old_m from u where nd is not null and is_active and nd < hoje;
  select count(*) into old_d from patrimonio_movimentacoes m join patrimonio pt on pt.id=m.patrimonio_id
    where m.church_id=bnu and m.type='emprestimo' and pt.status='emprestado' and m.expected_return_date < hoje;

  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) filter (where faixa='vencido') into fn_m from public.pendencias_itens(bnu,'pat_manutencao');
  select count(*) filter (where faixa='vencido'), string_agg(titulo, ' | ' order by titulo) filter (where titulo like 'TESTE par%' and faixa='vencido') into fn_d, nomes from public.pendencias_itens(bnu,'pat_devolucao');
  reset role;
  raise exception E'RESULTADO old_manut=% func_manut=% old_dev=% func_dev=%\n devolucao vencida na funcao (plantados): %', old_m, fn_m, old_d, fn_d, nomes;
end $t$;
-- ESPERADO (18/12/2026): old_manut=1 func_manut=1 old_dev=2 func_dev=1
--   devolucao vencida na funcao (plantados): TESTE par bemD emprestado 2x
