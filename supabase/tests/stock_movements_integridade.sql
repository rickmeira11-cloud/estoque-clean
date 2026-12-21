-- Teste da integridade entre igrejas em stock_movements (migration 20261221000001_stock_movements_integridade).
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception; o "erro" final e o resultado.
-- Dados plantados (produto/depositos com "example.invalid" no nome); nada real e gravado.
-- Para testar ANTES de aplicar, cole a migration 000001 antes deste bloco, na mesma execucao (o DDL tambem e desfeito).
--
-- Cada verificacao aparece como  nome=PASS  ou  nome=FAIL(obtido=... esperado=...).
-- Resultado esperado DEPOIS da migration: tudo PASS.
-- Resultado esperado ANTES da migration: passam so as legitimas (movimentacao_legitima_*), view_legivel,
--   view_select_authenticated, view_anon_sem_acesso e mensagens_sem_dados_de_outra_igreja; FALHAM as demais
--   (produto/local/destino de outra igreja, sonda, recusas_*, mensagens_preenchidas, view_sem_escrita_*,
--   gatilho_roda_antes_do_saldo, funcao_*).
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid;
  adm uuid; pa uuid; pb uuid; l1 uuid; l2 uuid; l3 uuid;
  out text := ''; r text; r1 text; r2 text; r3 text; n int; n0 int; q int; q0 int; a0 int; vis int;
  msgs text := '';
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id
    where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu
      and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;

  insert into products(church_id,name) values (bnu,'Teste Integridade A example.invalid') returning id into pa;
  insert into products(church_id,name) values (tbo,'Teste Integridade B example.invalid') returning id into pb;
  insert into locations(church_id,name) values (bnu,'Integ Deposito 1 example.invalid') returning id into l1;
  insert into locations(church_id,name) values (bnu,'Integ Deposito 2 example.invalid') returning id into l2;
  insert into locations(church_id,name) values (tbo,'Integ Deposito 3 example.invalid') returning id into l3;

  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;

  -- legitimas (admin autenticado da BNU, tudo da BNU)
  -- (pg_temp.chk so e chamada depois de reset role: authenticated nao executa a funcao auxiliar)
  begin insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'in',10); r1 := 'ok';
  exception when others then r1 := 'erro:' || sqlerrm; end;
  begin insert into stock_movements(church_id,product_id,location_id,destination_location_id,type,quantity) values (bnu,pa,l1,l2,'transfer',2); r2 := 'ok';
  exception when others then r2 := 'erro:' || sqlerrm; end;
  begin insert into stock_movements(church_id,product_id,type,quantity) values (bnu,pa,'in',1); r3 := 'ok';
  exception when others then r3 := 'erro:' || sqlerrm; end;

  reset role;
  out := out || pg_temp.chk('movimentacao_legitima_entrada', r1, 'ok');
  out := out || pg_temp.chk('movimentacao_legitima_transferencia', r2, 'ok');
  out := out || pg_temp.chk('movimentacao_legitima_sem_deposito', r3, 'ok');
  select count(*) into n0 from stock_movements where product_id in (pa,pb);
  select quantity into q0 from products where id=pa;
  select count(*) into a0 from audit_log where action='create_movement' and church_id in (bnu,tbo) and description like '%example.invalid%';
  set local role authenticated;

  -- produto de outra igreja (church_id da BNU, produto da TBO)
  begin insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pb,l1,'in',5); r1 := 'PERMITIDO';
  exception when others then r1 := sqlerrm; end;
  -- deposito (origem) de outra igreja
  begin insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l3,'in',5); r2 := 'PERMITIDO';
  exception when others then r2 := sqlerrm; end;
  -- destino de outra igreja
  begin insert into stock_movements(church_id,product_id,location_id,destination_location_id,type,quantity) values (bnu,pa,l1,l3,'transfer',1); r3 := 'PERMITIDO';
  exception when others then r3 := sqlerrm; end;
  reset role;
  out := out || pg_temp.chk('produto_de_outra_igreja', r1, 'Produto inválido para esta igreja.');
  out := out || pg_temp.chk('local_de_outra_igreja', r2, 'Depósito de origem inválido para esta igreja.');
  out := out || pg_temp.chk('destino_de_outra_igreja', r3, 'Depósito de destino inválido para esta igreja.');
  msgs := r1 || '|' || r2 || '|' || r3;

  -- a sonda do relatorio anterior: church_id da TBO para o produto da BNU (feita como postgres, so o gatilho decide)
  begin insert into stock_movements(church_id,product_id,type,quantity) values (tbo,pa,'in',5); r := 'PERMITIDO';
  exception when others then r := sqlerrm; end;
  out := out || pg_temp.chk('sonda_church_id_de_outra_igreja', r, 'Produto inválido para esta igreja.');

  -- as recusas nao gravam nada nem mudam saldo/auditoria
  select count(*) into n from stock_movements where product_id in (pa,pb);
  out := out || pg_temp.chk('recusas_nao_gravam_linha', n::text, n0::text);
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('recusas_nao_mudam_saldo', q::text, q0::text);
  select count(*) into n from audit_log where action='create_movement' and church_id in (bnu,tbo) and description like '%example.invalid%';
  out := out || pg_temp.chk('recusas_nao_auditam', n::text, a0::text);

  -- as mensagens nao revelam dados de outra igreja
  out := out || pg_temp.chk('mensagens_sem_dados_de_outra_igreja',
    (msgs !~* ('example\.invalid|' || tbo::text || '|' || pb::text || '|' || l3::text))::text, 'true');
  out := out || pg_temp.chk('mensagens_preenchidas', (msgs !~ 'PERMITIDO')::text, 'true');

  -- a view continua legivel (admin autenticado da BNU ve o saldo do produto plantado)
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into vis from product_location_balance where product_id=pa and location_id=l1;
  reset role;
  out := out || pg_temp.chk('view_legivel', vis::text, '1');
  out := out || pg_temp.chk('view_select_authenticated', has_table_privilege('authenticated','public.product_location_balance','select')::text, 'true');
  out := out || pg_temp.chk('view_sem_escrita_insert', has_table_privilege('authenticated','public.product_location_balance','insert')::text, 'false');
  out := out || pg_temp.chk('view_sem_escrita_update', has_table_privilege('authenticated','public.product_location_balance','update')::text, 'false');
  out := out || pg_temp.chk('view_sem_escrita_delete', has_table_privilege('authenticated','public.product_location_balance','delete')::text, 'false');
  out := out || pg_temp.chk('view_anon_sem_acesso', has_table_privilege('anon','public.product_location_balance','select')::text, 'false');

  -- ordem dos gatilhos BEFORE INSERT: integridade antes do saldo
  select string_agg(t.tgname, ',' order by t.tgname) into r from pg_trigger t
   where t.tgrelid='public.stock_movements'::regclass and not t.tgisinternal and (t.tgtype & 2) = 2 and (t.tgtype & 4) = 4;
  out := out || pg_temp.chk('gatilho_roda_antes_do_saldo', r, 'trg_check_church_integrity,trg_check_stock_balance');

  -- funcao: SECURITY DEFINER, search_path fixo, EXECUTE so para o postgres
  select (p.prosecdef and exists(select 1 from unnest(p.proconfig) c where c = 'search_path=public, pg_temp'))::text into r
    from pg_proc p where p.proname='fn_check_church_integrity' and p.pronamespace='public'::regnamespace;
  out := out || pg_temp.chk('funcao_definer_e_search_path', coalesce(r,'false'), 'true');
  select count(*) into n from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    where p.proname='fn_check_church_integrity' and p.pronamespace='public'::regnamespace and a.grantee <> p.proowner;
  out := out || pg_temp.chk('funcao_execute_so_postgres', n::text, '0');
  out := out || pg_temp.chk('funcao_anon_authenticated_sem_execute',
    (select (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))::text
       from pg_proc p where p.proname='fn_check_church_integrity' and p.pronamespace='public'::regnamespace), 'false');

  raise exception 'RESULTADO %', out;
end $t$;
