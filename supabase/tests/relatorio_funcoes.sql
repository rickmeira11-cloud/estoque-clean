-- Teste da migration 20261230000003_relatorio_funcoes (funcoes de relatorio do link secreto, etapa 2).
-- Roda no banco real e TUDO e desfeito (raise exception no fim). Cole a migration antes deste bloco, na mesma execucao.
-- Planta so dados ficticios ("TESTE rel ...") em igrejas de teste criadas na propria transacao; nenhum id e impresso.
-- Esperado: tudo PASS.
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

create function pg_temp.como(p_role text, p_uid uuid, p_sql text) returns text language plpgsql as $f$
declare r text;
begin
  execute 'set local role ' || quote_ident(p_role);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', p_role)::text, true);
  execute p_sql into r;
  reset role;
  return r;
exception when others then
  reset role;
  return 'ERR:' || sqlstate;
end $f$;

create function pg_temp.estado(p_sql text) returns text language plpgsql as $f$
begin execute p_sql; return 'ok';
exception when others then return sqlstate; end $f$;

-- todas as chaves de um jsonb (recursivo)
create function pg_temp.chaves(j jsonb) returns text[] language plpgsql as $f$
declare k text; v jsonb; el jsonb; res text[] := '{}';
begin
  if jsonb_typeof(j) = 'object' then
    for k, v in select * from jsonb_each(j) loop res := res || k || pg_temp.chaves(v); end loop;
  elsif jsonb_typeof(j) = 'array' then
    for el in select * from jsonb_array_elements(j) loop res := res || pg_temp.chaves(el); end loop;
  end if;
  return res;
end $f$;

do $t$
declare
  c1 uuid; c2 uuid; c3 uuid; bnu uuid := '8db14705-9da8-4844-8b01-a73845297831';
  la uuid; lb uuid; lo uuid; po uuid; fo uuid; p1 uuid; p2 uuid; et uuid; fa uuid; fc uuid; fs uuid; ev uuid;
  hoje date := current_date;
  out text := ''; r text; j jsonb; i int;
  permitidas text[] := array['totais','produtos','unidades','criticos','zerados','por_deposito','deposito','por_categoria','categoria','periodo','inicio','fim',
    'por_tipo','tipo','movimentos','quantidade','por_dia','dia','entradas','saidas','registros','por_situacao','situacao','resumo','cultos','media_adultos',
    'media_criancas','total_congregacao','cultos_com_servindo','media_servindo','turno','adultos','criancas','servindo','total'];
  fns text[] := array['public.relatorio_estoque_saldo(uuid)','public.relatorio_estoque_movimentacoes(uuid,date,date)',
    'public.relatorio_patrimonio_resumo(uuid)','public.relatorio_presenca_cultos(uuid,date,date)'];
  segredos text[] := array['SERIE-SECRETA','FORNECEDOR SECRETO','TESTE rel Prod','TESTE rel Bem','Fulano','example.invalid','9999'];
begin
  insert into churches (name) values ('TESTE rel A') returning id into c1;
  insert into churches (name) values ('TESTE rel B') returning id into c2;
  insert into churches (name) values ('TESTE rel vazia') returning id into c3;

  -- ===== estrutura e permissoes =====
  select count(*)::text into r from unnest(fns) f
    where has_function_privilege('anon', f::regprocedure, 'execute') or has_function_privilege('authenticated', f::regprocedure, 'execute')
       or has_function_privilege('public', f::regprocedure, 'execute');
  out := out || pg_temp.chk('anon_authenticated_public_sem_execute', r, '0');
  select count(*)::text into r from unnest(fns) f where not has_function_privilege('service_role', f::regprocedure, 'execute');
  out := out || pg_temp.chk('service_role_executa_as_4', r, '0');
  select count(*)::text into r from unnest(fns) f join pg_proc p on p.oid = f::regprocedure
    where p.prosecdef and exists (select 1 from unnest(p.proconfig) c where c = 'search_path=public, pg_temp');
  out := out || pg_temp.chk('secdef_com_search_path_fixo', r, '4');
  out := out || pg_temp.chk('authenticated_negado', pg_temp.como('authenticated', gen_random_uuid(), format('select public.relatorio_patrimonio_resumo(%L)::text', c1)), 'ERR:42501');
  out := out || pg_temp.chk('anon_negado', pg_temp.como('anon', null, format('select public.relatorio_estoque_saldo(%L)::text', c1)), 'ERR:42501');

  -- ===== dados de teste: igreja A =====
  insert into locations (church_id, name) values (c1, 'TESTE rel Dep A') returning id into la;
  insert into locations (church_id, name) values (c1, 'TESTE rel Dep B') returning id into lb;
  insert into products (church_id, name, category, min_stock, quantity) values (c1, 'TESTE rel Prod 1', 'TESTE rel Cat', 5, 0) returning id into p1;
  insert into products (church_id, name, category, min_stock, quantity) values (c1, 'TESTE rel Prod 2', null, 0, 0) returning id into p2;
  insert into stock_movements (church_id, product_id, type, quantity, location_id) values (c1, p1, 'in', 10, la);
  insert into stock_movements (church_id, product_id, type, quantity, location_id) values (c1, p1, 'out', 3, la);
  insert into stock_movements (church_id, product_id, type, quantity, location_id) values (c1, p2, 'in', 4, lb);
  insert into stock_movements (church_id, product_id, type, quantity, location_id, created_at) values (c1, p2, 'in', 77, lb, now() - interval '400 days');
  -- saldo do produto fixado de forma explicita (nao depende de gatilho)
  update products set quantity = 3 where id = p1;
  update products set quantity = 4 where id = p2;
  -- igreja B (nao pode aparecer nos relatorios da A)
  insert into locations (church_id, name) values (c2, 'TESTE rel Dep OUTRA') returning id into lo;
  insert into products (church_id, name, category) values (c2, 'TESTE rel Prod OUTRA', 'TESTE rel Cat OUTRA') returning id into po;
  insert into stock_movements (church_id, product_id, type, quantity, location_id) values (c2, po, 'in', 500, lo);

  insert into patrimonio (church_id, name, category, quantity, status, serial_number, supplier, notes, acquisition_value)
    values (c1, 'TESTE rel Bem 1', 'TESTE rel Cat X', 2, 'ativo', 'SERIE-SECRETA', 'FORNECEDOR SECRETO', 'obs example.invalid', 9999);
  insert into patrimonio (church_id, name, category, quantity, status) values (c1, 'TESTE rel Bem 2', 'TESTE rel Cat X', 1, 'em_manutencao');
  insert into patrimonio (church_id, name, category, quantity, status) values (c1, 'TESTE rel Bem 3', null, 5, 'ativo');
  insert into patrimonio (church_id, name, category, quantity, status, is_active) values (c1, 'TESTE rel Bem 4', 'TESTE rel Cat X', 50, 'ativo', false);
  insert into patrimonio (church_id, name, category, quantity, status) values (c2, 'TESTE rel Bem OUTRA', 'TESTE rel Cat OUTRA', 900, 'ativo');

  insert into event_types (church_id, name) values (c1, 'TESTE rel Culto') returning id into et;
  insert into event_type_fields (event_type_id, field_key, label, field_type) values (et, 'adultos_presentes', 'Adultos', 'number') returning id into fa;
  insert into event_type_fields (event_type_id, field_key, label, field_type) values (et, 'criancas', 'Criancas', 'number') returning id into fc;
  insert into event_type_fields (event_type_id, field_key, label, field_type) values (et, 'pessoas_servindo', 'Servindo', 'number') returning id into fs;
  -- culto 1: manha, com servindo
  insert into events (church_id, name, event_type_id, event_date, event_time) values (c1, 'TESTE rel Culto Fulano', et, hoje - 10, '09:00') returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fa, 50), (ev, fc, 10), (ev, fs, 5);
  -- culto 2: noite, sem servindo (nao informado)
  insert into events (church_id, name, event_type_id, event_date, event_time) values (c1, 'TESTE rel Culto Fulano', et, hoje - 10, '19:00') returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fa, 30), (ev, fc, 5);
  -- culto 3: manha, com servindo
  insert into events (church_id, name, event_type_id, event_date, event_time) values (c1, 'TESTE rel Culto Fulano', et, hoje - 5, '10:00') returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fa, 40), (ev, fc, 20), (ev, fs, 3);
  -- fora do periodo padrao (90 dias) e evento que nao e culto
  insert into events (church_id, name, event_type_id, event_date, event_time) values (c1, 'TESTE rel Culto antigo', et, hoje - 200, '09:00') returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fa, 999), (ev, fc, 999);
  -- igreja B tem culto proprio
  insert into event_types (church_id, name) values (c2, 'TESTE rel Culto B') returning id into et;
  insert into event_type_fields (event_type_id, field_key, label, field_type) values (et, 'adultos_presentes', 'Adultos', 'number') returning id into fo;
  insert into events (church_id, name, event_type_id, event_date, event_time) values (c2, 'TESTE rel Culto B', et, hoje - 3, '09:00') returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fo, 777);

  -- ===== estoque_saldo =====
  j := public.relatorio_estoque_saldo(c1);
  out := out || pg_temp.chk('saldo_produtos', j #>> '{totais,produtos}', '2');
  out := out || pg_temp.chk('saldo_unidades_total', j #>> '{totais,unidades}', '7');
  out := out || pg_temp.chk('saldo_criticos', j #>> '{totais,criticos}', '1');
  out := out || pg_temp.chk('saldo_depositos_so_da_igreja', jsonb_array_length(j -> 'por_deposito')::text, '2');
  select (e ->> 'unidades') into r from jsonb_array_elements(j -> 'por_deposito') e where e ->> 'deposito' = 'TESTE rel Dep A';
  out := out || pg_temp.chk('saldo_deposito_A', r, '7');
  select (e ->> 'unidades') into r from jsonb_array_elements(j -> 'por_deposito') e where e ->> 'deposito' = 'TESTE rel Dep B';
  -- o saldo por deposito e cumulativo: inclui a entrada antiga de 77 (4 + 77), diferente do relatorio de movimentos, que respeita o periodo
  out := out || pg_temp.chk('saldo_deposito_B', r, '81');
  out := out || pg_temp.chk('saldo_sem_categoria_de_outra_igreja', (j::text like '%OUTRA%')::text, 'false');
  select (e ->> 'categoria') into r from jsonb_array_elements(j -> 'por_categoria') e where e ->> 'categoria' = 'Sem categoria';
  out := out || pg_temp.chk('saldo_categoria_vazia_vira_sem_categoria', r, 'Sem categoria');

  -- ===== estoque_movimentacoes =====
  j := public.relatorio_estoque_movimentacoes(c1);
  select (e ->> 'quantidade') into r from jsonb_array_elements(j -> 'por_tipo') e where e ->> 'tipo' = 'in';
  out := out || pg_temp.chk('mov_entradas_quantidade_sem_o_antigo', r, '14');
  select (e ->> 'movimentos') into r from jsonb_array_elements(j -> 'por_tipo') e where e ->> 'tipo' = 'in';
  out := out || pg_temp.chk('mov_entradas_movimentos', r, '2');
  select (e ->> 'quantidade') into r from jsonb_array_elements(j -> 'por_tipo') e where e ->> 'tipo' = 'out';
  out := out || pg_temp.chk('mov_saidas_quantidade', r, '3');
  select sum((e ->> 'entradas')::int)::text into r from jsonb_array_elements(j -> 'por_dia') e;
  out := out || pg_temp.chk('mov_por_dia_soma_entradas', r, '14');
  select sum((e ->> 'saidas')::int)::text into r from jsonb_array_elements(j -> 'por_dia') e;
  out := out || pg_temp.chk('mov_por_dia_soma_saidas', r, '3');
  out := out || pg_temp.chk('mov_por_deposito', jsonb_array_length(j -> 'por_deposito')::text, '2');
  out := out || pg_temp.chk('mov_periodo_padrao_inicia_no_mes', (j #>> '{periodo,inicio}'), to_char(date_trunc('month', now()), 'YYYY-MM-DD'));
  j := public.relatorio_estoque_movimentacoes(c1, hoje - 365, hoje);
  select (e ->> 'quantidade') into r from jsonb_array_elements(j -> 'por_tipo') e where e ->> 'tipo' = 'in';
  out := out || pg_temp.chk('mov_periodo_365_dias_ainda_exclui_400', r, '14');
  j := public.relatorio_estoque_movimentacoes(c1, hoje, hoje);
  out := out || pg_temp.chk('mov_periodo_de_1_dia', jsonb_array_length(j -> 'por_dia')::text, '1');
  out := out || pg_temp.chk('mov_fim_antes_do_inicio', pg_temp.estado(format('select public.relatorio_estoque_movimentacoes(%L, current_date, current_date - 1)', c1)), '22023');
  out := out || pg_temp.chk('mov_periodo_maior_que_366', pg_temp.estado(format('select public.relatorio_estoque_movimentacoes(%L, current_date - 400, current_date)', c1)), '22023');
  out := out || pg_temp.chk('mov_igreja_nula', pg_temp.estado('select public.relatorio_estoque_movimentacoes(null)'), '22023');

  -- ===== patrimonio_resumo =====
  j := public.relatorio_patrimonio_resumo(c1);
  out := out || pg_temp.chk('patr_registros_ativos', j #>> '{totais,registros}', '3');
  out := out || pg_temp.chk('patr_unidades_ativas', j #>> '{totais,unidades}', '8');
  select (e ->> 'unidades') into r from jsonb_array_elements(j -> 'por_categoria') e where e ->> 'categoria' = 'TESTE rel Cat X';
  out := out || pg_temp.chk('patr_categoria_X', r, '3');
  select (e ->> 'unidades') into r from jsonb_array_elements(j -> 'por_categoria') e where e ->> 'categoria' = 'Sem categoria';
  out := out || pg_temp.chk('patr_sem_categoria', r, '5');
  select (e ->> 'unidades') into r from jsonb_array_elements(j -> 'por_situacao') e where e ->> 'situacao' = 'em_manutencao';
  out := out || pg_temp.chk('patr_situacao_manutencao', r, '1');
  out := out || pg_temp.chk('patr_sem_outra_igreja', (j::text like '%OUTRA%')::text, 'false');
  out := out || pg_temp.chk('patr_igreja_nula', pg_temp.estado('select public.relatorio_patrimonio_resumo(null)'), '22023');

  -- ===== presenca_cultos =====
  j := public.relatorio_presenca_cultos(c1);
  out := out || pg_temp.chk('culto_quantidade_no_periodo', j #>> '{resumo,cultos}', '3');
  out := out || pg_temp.chk('culto_media_adultos', j #>> '{resumo,media_adultos}', '40.0');
  out := out || pg_temp.chk('culto_media_criancas', j #>> '{resumo,media_criancas}', '11.7');
  out := out || pg_temp.chk('culto_total_congregacao', j #>> '{resumo,total_congregacao}', '155');
  out := out || pg_temp.chk('culto_com_servindo', j #>> '{resumo,cultos_com_servindo}', '2');
  out := out || pg_temp.chk('culto_media_servindo_so_dos_informados', j #>> '{resumo,media_servindo}', '4.0');
  out := out || pg_temp.chk('culto_servindo_nao_informado_e_null', (j #> '{cultos,1,servindo}')::text, 'null');
  out := out || pg_temp.chk('culto_turnos', (j #>> '{cultos,0,turno}') || ',' || (j #>> '{cultos,1,turno}') || ',' || (j #>> '{cultos,2,turno}'), 'manhã,noite,manhã');
  out := out || pg_temp.chk('culto_sem_o_de_200_dias', (j::text like '%999%')::text, 'false');
  out := out || pg_temp.chk('culto_sem_o_da_outra_igreja', (j::text like '%777%')::text, 'false');
  j := public.relatorio_presenca_cultos(c1, hoje - 365, hoje);
  out := out || pg_temp.chk('culto_periodo_maior_inclui_antigo', j #>> '{resumo,cultos}', '4');
  out := out || pg_temp.chk('culto_periodo_invalido', pg_temp.estado(format('select public.relatorio_presenca_cultos(%L, current_date, current_date - 1)', c1)), '22023');
  out := out || pg_temp.chk('culto_periodo_maior_que_366', pg_temp.estado(format('select public.relatorio_presenca_cultos(%L, current_date - 500, current_date)', c1)), '22023');

  -- ===== igreja sem dados =====
  out := out || pg_temp.chk('vazia_saldo', (public.relatorio_estoque_saldo(c3) #>> '{totais,produtos}') || ',' || jsonb_array_length(public.relatorio_estoque_saldo(c3) -> 'por_deposito'), '0,0');
  out := out || pg_temp.chk('vazia_mov', jsonb_array_length(public.relatorio_estoque_movimentacoes(c3) -> 'por_tipo')::text, '0');
  out := out || pg_temp.chk('vazia_patr', public.relatorio_patrimonio_resumo(c3) #>> '{totais,unidades}', '0');
  j := public.relatorio_presenca_cultos(c3);
  out := out || pg_temp.chk('vazia_cultos', (j #>> '{resumo,cultos}') || ',' || coalesce(j #>> '{resumo,media_servindo}', 'null') || ',' || jsonb_array_length(j -> 'cultos'), '0,null,0');
  out := out || pg_temp.chk('igreja_inexistente_devolve_vazio', public.relatorio_patrimonio_resumo(gen_random_uuid()) #>> '{totais,registros}', '0');

  -- ===== nada de dado pessoal/identificador na saida (igreja de teste e igreja real, sem imprimir valores) =====
  foreach r in array array[c1::text, bnu::text] loop
    for i in 1..4 loop
      j := case i
        when 1 then public.relatorio_estoque_saldo(r::uuid)
        when 2 then public.relatorio_estoque_movimentacoes(r::uuid, hoje - 365, hoje)
        when 3 then public.relatorio_patrimonio_resumo(r::uuid)
        else public.relatorio_presenca_cultos(r::uuid, hoje - 365, hoje) end;
      out := out || pg_temp.chk('chaves_so_da_lista_' || i || '_' || case when r = c1::text then 'teste' else 'real' end,
        (select count(*) from unnest(pg_temp.chaves(j)) k where k <> all (permitidas))::text, '0');
      out := out || pg_temp.chk('sem_uuid_' || i || '_' || case when r = c1::text then 'teste' else 'real' end,
        (j::text ~ '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')::text, 'false');
      out := out || pg_temp.chk('sem_arroba_' || i || '_' || case when r = c1::text then 'teste' else 'real' end, (j::text like '%@%')::text, 'false');
    end loop;
  end loop;
  -- campos sensiveis plantados nunca aparecem
  select count(*)::text into r from unnest(segredos) s
    where (public.relatorio_estoque_saldo(c1)::text || public.relatorio_patrimonio_resumo(c1)::text || public.relatorio_presenca_cultos(c1)::text
           || public.relatorio_estoque_movimentacoes(c1)::text) like '%' || s || '%';
  out := out || pg_temp.chk('segredos_plantados_nao_vazam', r, '0');

  raise exception 'RESULTADO:%', out;
end $t$;
