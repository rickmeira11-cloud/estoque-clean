-- Teste dos gatilhos de stock_movements (migration 20261221000002_stock_movements_gatilhos).
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception; o "erro" final e o resultado.
-- Dados plantados (produto/depositos com "example.invalid" no nome); nada real e gravado.
-- Para testar ANTES de aplicar, cole as migrations 20261221000001 (integridade) e 20261221000002 (esta) antes deste bloco,
-- na mesma execucao (o DDL tambem e desfeito). Depois de aplicadas, rode so este bloco.
--
-- Cada verificacao aparece como  nome=PASS  ou  nome=FAIL(obtido)  (e "esperado" so quando util).
-- Resultado esperado DEPOIS da migration: tudo PASS.
-- Resultado esperado ANTES da migration (estado atual de producao): as seguintes dao FAIL, e so elas
--   (sao justamente o que a migration corrige): ajuste_positivo, ajuste_negativo,
--   unico_gatilho_de_saldo, search_path_fixo_<funcao> (4 linhas), funcao_redundante_removida, gatilhos
--   (a lista esperada de gatilhos inclui trg_check_church_integrity, da migration 000001).
--
-- Cenarios: entrada (feita como admin autenticado: confere o caminho SECURITY DEFINER e o user_id da auditoria),
-- saida, transferencia, saldo insuficiente (mensagem exata, em saida e em transferencia, sem deixar linha),
-- duas igrejas (produto de outra igreja nao e afetado), 1 linha de create_movement por movimentacao,
-- last_purchase_value, ajuste positivo e negativo (delta com sinal), gatilho unico de saldo, EXECUTE das funcoes.
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid;
  adm uuid; pa uuid; pb uuid; l1 uuid; l2 uuid; l3 uuid;
  out text := ''; q int; q2 int; n int; r text; lpv numeric; aud_user uuid;
  ids uuid[] := '{}'; mid uuid;
  fns text[] := array['fn_check_stock_balance','fn_audit_stock_movement','fn_update_last_purchase_value','fn_update_product_quantity'];
  f text;
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id
    where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu
      and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;

  -- plantio (como postgres)
  insert into products(church_id,name) values (bnu,'Teste Gatilho A example.invalid') returning id into pa;
  insert into products(church_id,name) values (tbo,'Teste Gatilho B example.invalid') returning id into pb;
  insert into locations(church_id,name) values (bnu,'Deposito 1 example.invalid') returning id into l1;
  insert into locations(church_id,name) values (bnu,'Deposito 2 example.invalid') returning id into l2;
  insert into locations(church_id,name) values (tbo,'Deposito 3 example.invalid') returning id into l3;

  -- 1) ENTRADA de 10 (custo 5.5) como admin autenticado da BNU
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  begin
    insert into stock_movements(church_id,product_id,location_id,type,quantity,unit_cost) values (bnu,pa,l1,'in',10,5.5) returning id into mid;
    r := 'ok';
  exception when others then r := 'erro:' || sqlerrm; end;
  reset role;
  out := out || pg_temp.chk('entrada_como_admin', r, 'ok');
  ids := ids || mid;
  select quantity, last_purchase_value into q, lpv from products where id=pa;
  out := out || pg_temp.chk('entrada_saldo_total', q::text, '10');
  out := out || pg_temp.chk('entrada_last_purchase_value', (lpv = 5.5)::text, 'true');
  select user_id into aud_user from audit_log where action='create_movement' and entity_id=mid;
  out := out || pg_temp.chk('audit_user_id_e_o_admin', (aud_user = adm)::text, 'true');

  -- 2) SAIDA de 3 no deposito 1
  insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'out',3) returning id into mid; ids := ids || mid;
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('saida_saldo_total', q::text, '7');

  -- 3) TRANSFERENCIA de 2 do deposito 1 para o 2 (saldo total nao muda; por deposito muda)
  insert into stock_movements(church_id,product_id,location_id,destination_location_id,type,quantity) values (bnu,pa,l1,l2,'transfer',2) returning id into mid; ids := ids || mid;
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('transferencia_saldo_total', q::text, '7');
  select location_quantity into q from product_location_balance where product_id=pa and location_id=l1;
  select location_quantity into q2 from product_location_balance where product_id=pa and location_id=l2;
  out := out || pg_temp.chk('transferencia_saldo_dep1', q::text, '5');
  out := out || pg_temp.chk('transferencia_saldo_dep2', q2::text, '2');

  -- 4) SALDO INSUFICIENTE (mensagem exata; nada gravado)
  select count(*) into n from stock_movements where product_id=pa;
  begin insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'out',100); r := 'PERMITIDO';
  exception when others then r := sqlerrm; end;
  out := out || pg_temp.chk('saida_insuficiente_msg', r, 'Saldo insuficiente. Disponível: 5, Solicitado: 100');
  begin insert into stock_movements(church_id,product_id,location_id,destination_location_id,type,quantity) values (bnu,pa,l1,l2,'transfer',6); r := 'PERMITIDO';
  exception when others then r := sqlerrm; end;
  out := out || pg_temp.chk('transferencia_insuficiente_msg', r, 'Saldo insuficiente. Disponível: 5, Solicitado: 6');
  select count(*) into q from stock_movements where product_id=pa;
  out := out || pg_temp.chk('recusa_nao_grava_linha', q::text, n::text);
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('recusa_nao_muda_saldo', q::text, '7');

  -- 5) DUAS IGREJAS: entrada de 6 do produto da TBO nao mexe no produto da BNU
  insert into stock_movements(church_id,product_id,location_id,type,quantity) values (tbo,pb,l3,'in',6) returning id into mid; ids := ids || mid;
  select quantity into q from products where id=pb;
  out := out || pg_temp.chk('igreja_b_saldo', q::text, '6');
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('igreja_a_intacta', q::text, '7');
  -- a saida do deposito de uma igreja nao enxerga o saldo da outra: saldo do dep.3 (TBO) para o produto B e 6
  begin insert into stock_movements(church_id,product_id,location_id,type,quantity) values (tbo,pb,l3,'out',7); r := 'PERMITIDO';
  exception when others then r := sqlerrm; end;
  out := out || pg_temp.chk('igreja_b_insuficiente_msg', r, 'Saldo insuficiente. Disponível: 6, Solicitado: 7');

  -- 6) AJUSTE: delta com sinal (+4 e depois -1) => 7 + 4 - 1 = 10
  insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'adjustment',4) returning id into mid; ids := ids || mid;
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('ajuste_positivo', q::text, '11');
  insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'adjustment',-1) returning id into mid; ids := ids || mid;
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('ajuste_negativo', q::text, '10');
  select location_quantity into q from product_location_balance where product_id=pa and location_id=l1;
  out := out || pg_temp.chk('ajuste_saldo_dep1_view', q::text, '8');

  -- 7) AUDITORIA: exatamente 1 linha create_movement por movimentacao (e nenhuma das recusadas)
  select count(*) into n from audit_log where action='create_movement' and entity_id = any(ids);
  out := out || pg_temp.chk('audit_uma_por_movimentacao', n::text, array_length(ids,1)::text);
  select count(*) into n from (select entity_id from audit_log where action='create_movement' and entity_id = any(ids) group by entity_id having count(*)<>1) z;
  out := out || pg_temp.chk('audit_sem_duplicata', n::text, '0');

  -- 8) GATILHOS: um unico dono do saldo e o conjunto esperado
  select count(*) into n from pg_trigger t join pg_proc p on p.oid=t.tgfoid
   where t.tgrelid='public.stock_movements'::regclass and not t.tgisinternal and p.proname in ('fn_update_product_quantity','update_product_quantity');
  out := out || pg_temp.chk('unico_gatilho_de_saldo', n::text, '1');
  select string_agg(t.tgname, ',' order by t.tgname) into r from pg_trigger t where t.tgrelid='public.stock_movements'::regclass and not t.tgisinternal;
  out := out || pg_temp.chk('gatilhos', r, 'trg_audit_stock_movement,trg_check_church_integrity,trg_check_stock_balance,trg_update_last_purchase_value,trg_update_product_quantity');
  select count(*) into n from pg_proc where proname='update_product_quantity' and pronamespace='public'::regnamespace;
  out := out || pg_temp.chk('funcao_redundante_removida', n::text, '0');

  -- 9) FUNCOES: SECURITY DEFINER, search_path fixo, EXECUTE so para o postgres
  foreach f in array fns loop
    select (p.prosecdef and exists(select 1 from unnest(p.proconfig) c where c like 'search_path=%'))::text into r from pg_proc p where p.proname=f and p.pronamespace='public'::regnamespace;
    out := out || pg_temp.chk('search_path_fixo_' || f, case when r='true' then 'true' else 'false' end, 'true');
    select count(*) into n from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      where p.proname=f and p.pronamespace='public'::regnamespace and a.grantee <> p.proowner;
    out := out || pg_temp.chk('execute_so_postgres_' || f, n::text, '0');
  end loop;
  out := out || pg_temp.chk('anon_nao_executa', (select bool_or(has_function_privilege('anon', p.oid, 'execute'))::text from pg_proc p where p.proname = any(fns) and p.pronamespace='public'::regnamespace), 'false');
  out := out || pg_temp.chk('authenticated_nao_executa', (select bool_or(has_function_privilege('authenticated', p.oid, 'execute'))::text from pg_proc p where p.proname = any(fns) and p.pronamespace='public'::regnamespace), 'false');

  raise exception 'RESULTADO %', out;
end $t$;
