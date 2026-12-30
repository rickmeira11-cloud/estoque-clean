-- Teste da migration 20261230000005_relatorio_igreja (relatorios da Igreja do link secreto: so numeros).
-- Roda no banco real e TUDO e desfeito (raise exception no fim). Cole a migration antes deste bloco, na mesma execucao.
-- Planta so dados ficticios ("TESTE Pessoa NN", example.invalid) em igrejas de teste criadas na propria transacao; nenhum id e impresso.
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

-- valor de uma categoria numa lista [{"nome":..,"valor":..}]
create function pg_temp.val(lista jsonb, nome text) returns text language sql as
$$ select (select e->>'valor' from jsonb_array_elements(lista) e where e->>'nome' = nome) $$;

-- Invariante de privacidade: toda categoria nao vazia tem pelo menos 5, a menos que o total da lista seja menor que 5
create function pg_temp.sem_pequenos(lista jsonb) returns boolean language sql as
$$ select coalesce(bool_and((e->>'valor')::bigint = 0 or (e->>'valor')::bigint >= 5), true)
       or (select coalesce(sum((e->>'valor')::bigint), 0) from jsonb_array_elements(lista) e) < 5
   from jsonb_array_elements(lista) e $$;

do $t$
declare
  c1 uuid; c2 uuid; c3 uuid; bnu uuid := '8db14705-9da8-4844-8b01-a73845297831';
  ids uuid[]; i int; k int;
  mg uuid; mp uuid; mv uuid; ms uuid; mi uuid; ga uuid; gb uuid; gi uuid;
  tc uuid; tb uuid; tr uuid; fb uuid; ev uuid;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  hj date := current_date;
  out text := ''; r text; j jsonb; ja jsonb; l1 uuid; l2 uuid;
  hash1 bytea := sha256(convert_to('teste-igreja-1', 'UTF8'));
  hash2 bytea := sha256(convert_to('teste-igreja-2', 'UTF8'));
  permitidas text[] := array['totais','ativos','inativos','sem_ministerio','sem_grupo','sem_data_nascimento','cobertura','nome','valor','comunicacao',
    'por_faixa_etaria','por_bairro','crescimento','mes','novos','com_membros','vazios','sem_lider','membros_servindo','por_ministerio','membros_em_grupos',
    'potencial_lideranca','por_grupo','periodo','inicio','fim','eventos','batizados','por_tipo'];
  fns text[] := array['public.relatorio_igreja_membros(uuid)','public.relatorio_igreja_ministerios(uuid)','public.relatorio_igreja_grupos(uuid)',
    'public.relatorio_igreja_eventos(uuid,date,date)','public._relatorio_agrupar(text[],bigint[],integer,text)'];
  segredos text[] := array['TESTE Pessoa','TESTE Casa do Fulano','SECRETO','99999-9999','example.invalid','Rua Secreta','Conjuge','TESTE Grupo B'];
begin
  insert into churches (name) values ('TESTE ig A') returning id into c1;
  insert into churches (name) values ('TESTE ig B') returning id into c2;
  insert into churches (name) values ('TESTE ig vazia') returning id into c3;

  -- ===== permissoes =====
  select count(*)::text into r from unnest(fns) f
    where has_function_privilege('anon', f::regprocedure, 'execute') or has_function_privilege('authenticated', f::regprocedure, 'execute')
       or has_function_privilege('public', f::regprocedure, 'execute');
  out := out || pg_temp.chk('anon_authenticated_public_sem_execute', r, '0');
  select count(*)::text into r from unnest(fns) f where not has_function_privilege('service_role', f::regprocedure, 'execute');
  out := out || pg_temp.chk('service_role_executa_as_5', r, '0');
  select count(*)::text into r from unnest(fns[1:4]) f join pg_proc p on p.oid = f::regprocedure
    where p.prosecdef and exists (select 1 from unnest(p.proconfig) c where c = 'search_path=public, pg_temp');
  out := out || pg_temp.chk('secdef_com_search_path_fixo', r, '4');
  out := out || pg_temp.chk('authenticated_negado', pg_temp.como('authenticated', gen_random_uuid(), format('select public.relatorio_igreja_membros(%L)::text', c1)), 'ERR:42501');
  out := out || pg_temp.chk('anon_negado', pg_temp.como('anon', null, format('select public.relatorio_igreja_grupos(%L)::text', c1)), 'ERR:42501');
  out := out || pg_temp.chk('igreja_nula_22023', pg_temp.estado('select public.relatorio_igreja_membros(null)'), '22023');
  out := out || pg_temp.chk('periodo_maior_que_366_22023', pg_temp.estado(format('select public.relatorio_igreja_eventos(%L, %L, %L)', c1, hj - 400, hj)), '22023');
  out := out || pg_temp.chk('periodo_invertido_22023', pg_temp.estado(format('select public.relatorio_igreja_eventos(%L, %L, %L)', c1, hj, hj - 1)), '22023');

  -- ===== agrupador de grupos pequenos (unitario) =====
  out := out || pg_temp.chk('agr_vazio', public._relatorio_agrupar(array[]::text[], array[]::bigint[])::text, '[]');
  out := out || pg_temp.chk('agr_tamanhos_diferentes', pg_temp.estado($$select public._relatorio_agrupar(array['a'], array[1::bigint,2])$$), '22023');
  out := out || pg_temp.chk('agr_pequenos_somam_cinco', public._relatorio_agrupar(array['A','B','C'], array[10,3,2]::bigint[])::text,
    '[{"nome": "A", "valor": 10}, {"nome": "Outros", "valor": 5}]');
  out := out || pg_temp.chk('agr_um_pequeno_absorve_o_menor', public._relatorio_agrupar(array['A','B','C'], array[10,1,6]::bigint[])::text,
    '[{"nome": "A", "valor": 10}, {"nome": "Outros", "valor": 7}]');
  out := out || pg_temp.chk('agr_tudo_pequeno_vira_um_so', public._relatorio_agrupar(array['A','B','C'], array[10,2,1]::bigint[])::text,
    '[{"nome": "Outros", "valor": 13}]');
  out := out || pg_temp.chk('agr_zero_fica', public._relatorio_agrupar(array['A','B'], array[10,0]::bigint[])::text,
    '[{"nome": "A", "valor": 10}, {"nome": "B", "valor": 0}]');
  out := out || pg_temp.chk('agr_ordem_preservada', public._relatorio_agrupar(array['X','Y','Z'], array[9,5,7]::bigint[])::text,
    '[{"nome": "X", "valor": 9}, {"nome": "Y", "valor": 5}, {"nome": "Z", "valor": 7}]');
  out := out || pg_temp.chk('agr_nome_do_outros', public._relatorio_agrupar(array['A','B'], array[7,2]::bigint[], 5, 'Outros bairros')::text,
    '[{"nome": "Outros bairros", "valor": 9}]');
  -- propriedade: soma preservada e nenhuma categoria pequena sozinha, em 300 listas aleatorias
  k := 0;
  for i in 1..300 loop
    declare n int := 1 + floor(random() * 8)::int; nomes text[]; vals bigint[]; s bigint; ssaida bigint; saida jsonb; x int;
    begin
      nomes := array(select 'c' || g from generate_series(1, n) g);
      vals := array(select floor(random() * 12)::bigint from generate_series(1, n));
      saida := public._relatorio_agrupar(nomes, vals);
      select sum(v) into s from unnest(vals) v;
      select coalesce(sum((e->>'valor')::bigint), 0) into ssaida from jsonb_array_elements(saida) e;
      if s is distinct from ssaida or not pg_temp.sem_pequenos(saida) then k := k + 1; end if;
    end;
  end loop;
  out := out || pg_temp.chk('agr_propriedade_300_listas', k::text, '0');

  -- ===== dados de teste: igreja A (23 ativos + 2 inativos) =====
  for i in 1..25 loop
    insert into members (church_id, full_name, is_active, neighborhood, birth_date, submitted_at, accepts_communication, wants_to_host_group,
                         phone, email, address_street, spouse_name, children_info)
    values (c1, 'TESTE Pessoa ' || lpad(i::text, 2, '0'), i <= 23,
      case when i <= 10 then 'Centro TESTE' when i <= 12 then ' centro teste ' when i <= 15 then 'Vila Rara' when i <= 17 then 'Beco Raro'
           when i <= 23 then null else 'Centro TESTE' end,
      case when i <= 6 then hoje - interval '30 years' when i <= 12 then hoje - interval '50 years' when i <= 15 then hoje - interval '10 years' else null end,
      case when i <= 5 then now() when i <= 12 then now() - interval '65 days' when i >= 24 then now() else null end,
      case when i <= 12 then true when i <= 15 then false else null end,
      case when i in (1, 5, 20) then 'Sim' else 'Não' end,
      '+55 99 99999-9999', 'pessoa' || i || '@example.invalid', 'Rua Secreta ' || i, 'Conjuge SECRETO ' || i, 'filho SECRETO');
  end loop;
  select array_agg(id order by full_name) into ids from members where church_id = c1 and is_active;

  insert into ministries (church_id, name) values (c1, 'TESTE Min Grande') returning id into mg;
  insert into ministries (church_id, name) values (c1, 'TESTE Min Pequeno') returning id into mp;
  insert into ministries (church_id, name) values (c1, 'TESTE Min Vazio') returning id into mv;
  insert into ministries (church_id, name) values (c1, 'TESTE Min SemLider') returning id into ms;
  insert into ministries (church_id, name, is_active) values (c1, 'TESTE Min Inativo', false) returning id into mi;
  for i in 1..6 loop insert into ministry_members (ministry_id, church_id, member_id, name, role) values (mg, c1, ids[i], 'x', case when i = 1 then 'lider' else 'membro' end); end loop;
  for i in 7..11 loop insert into ministry_members (ministry_id, church_id, member_id, name, role) values (ms, c1, ids[i], 'x', 'membro'); end loop;
  for i in 12..13 loop insert into ministry_members (ministry_id, church_id, member_id, name, role) values (mp, c1, ids[i], 'x', case when i = 12 then 'lider' else 'membro' end); end loop;
  for i in 14..17 loop insert into ministry_members (ministry_id, church_id, member_id, name, role) values (mi, c1, ids[i], 'x', 'lider'); end loop;
  -- vinculo desativado nao conta
  insert into ministry_members (ministry_id, church_id, member_id, name, role, is_active) values (mv, c1, ids[20], 'x', 'lider', false);

  insert into small_groups (church_id, name, weekday, time) values (c1, 'TESTE Casa do Fulano', 'domingo', '19:00') returning id into ga;
  insert into small_groups (church_id, name, weekday, time) values (c1, 'TESTE Grupo B', 'sexta', '20:00') returning id into gb;
  insert into small_groups (church_id, name, weekday, time, is_active) values (c1, 'TESTE Grupo Inativo', 'sabado', '18:00', false) returning id into gi;
  for i in 1..3 loop insert into small_group_members (small_group_id, member_id, role) values (ga, ids[i], case when i = 1 then 'leader' else 'member' end); end loop;
  for i in 4..10 loop insert into small_group_members (small_group_id, member_id, role) values (gb, ids[i], case when i = 4 then 'host' else 'member' end); end loop;
  for i in 18..19 loop insert into small_group_members (small_group_id, member_id, role) values (gi, ids[i], 'leader'); end loop;

  -- eventos: janela explicita (hj-5 .. hj+5) para nao depender do fuso na virada do dia
  insert into event_types (church_id, name) values (c1, 'TESTE Culto') returning id into tc;
  insert into event_types (church_id, name) values (c1, 'TESTE Batismo') returning id into tb;
  insert into event_types (church_id, name) values (c1, 'TESTE Reuniao') returning id into tr;
  insert into event_type_fields (event_type_id, field_key, label, field_type) values (tb, 'quantidade_batizados', 'Qtd', 'number') returning id into fb;
  for i in 1..3 loop insert into events (church_id, name, event_date, event_type_id) values (c1, 'TESTE Evento SECRETO culto ' || i, hj, tc); end loop;
  insert into events (church_id, name, event_date, event_type_id) values (c1, 'TESTE Evento SECRETO bat 1', hj, tb) returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fb, 4);
  insert into events (church_id, name, event_date, event_type_id) values (c1, 'TESTE Evento SECRETO bat 2', hj, tb) returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fb, 3);
  insert into events (church_id, name, event_date, event_type_id, is_active) values (c1, 'TESTE Evento SECRETO bat inativo', hj, tb, false) returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fb, 100);
  insert into events (church_id, name, event_date, event_type_id) values (c1, 'TESTE Evento SECRETO bat antigo', hj - 300, tb) returning id into ev;
  insert into event_field_values (event_id, field_id, value_number) values (ev, fb, 50);
  for i in 1..2 loop insert into events (church_id, name, event_date, event_type_id) values (c1, 'TESTE Evento SECRETO reuniao ' || i, hj, tr); end loop;
  insert into events (church_id, name, event_date) values (c1, 'TESTE Evento SECRETO sem tipo', hj);

  -- ===== igreja B: so bairros (absorcao em cascata) =====
  for i in 1..17 loop
    insert into members (church_id, full_name, neighborhood) values (c2, 'TESTE Pessoa B' || i, case when i <= 9 then 'Alfa' when i <= 11 then 'Beta' else 'Gama' end);
  end loop;

  -- ===== membros (A) =====
  j := public.relatorio_igreja_membros(c1);
  out := out || pg_temp.chk('mem_ativos', j#>>'{totais,ativos}', '23');
  out := out || pg_temp.chk('mem_inativos', j#>>'{totais,inativos}', '2');
  out := out || pg_temp.chk('mem_sem_data_nascimento', j#>>'{totais,sem_data_nascimento}', '8');
  out := out || pg_temp.chk('mem_sem_ministerio', j#>>'{totais,sem_ministerio}', '6');
  out := out || pg_temp.chk('mem_sem_grupo', j#>>'{totais,sem_grupo}', '11');
  out := out || pg_temp.chk('mem_cobertura_ambos', pg_temp.val(j->'cobertura', 'Ministério e 2ou+'), '10');
  out := out || pg_temp.chk('mem_cobertura_so_ministerio', pg_temp.val(j->'cobertura', 'Só ministério'), '7');
  out := out || pg_temp.chk('mem_cobertura_so_grupo', pg_temp.val(j->'cobertura', 'Só 2ou+'), '2');
  out := out || pg_temp.chk('mem_cobertura_nenhum', pg_temp.val(j->'cobertura', 'Nenhum dos dois'), '4');
  out := out || pg_temp.chk('mem_comunicacao_aceita', pg_temp.val(j->'comunicacao', 'Aceita'), '12');
  out := out || pg_temp.chk('mem_comunicacao_nao', pg_temp.val(j->'comunicacao', 'Não aceita'), '3');
  out := out || pg_temp.chk('mem_comunicacao_sem_info', pg_temp.val(j->'comunicacao', 'Sem informação'), '8');
  -- bairros: Centro 12 (variacao de caixa e espacos juntou), Nao informado 6, Vila 3 + Beco 2 = Outros 5; inativos fora
  out := out || pg_temp.chk('mem_bairro_centro_normalizado', pg_temp.val(j->'por_bairro', 'Centro Teste'), '12');
  out := out || pg_temp.chk('mem_bairro_nao_informado', pg_temp.val(j->'por_bairro', 'Não informado'), '6');
  out := out || pg_temp.chk('mem_bairro_outros', pg_temp.val(j->'por_bairro', 'Outros bairros'), '5');
  out := out || pg_temp.chk('mem_bairro_pequenos_nao_aparecem', (j->'por_bairro')::text like '%Vila Rara%' or (j->'por_bairro')::text like '%Beco Raro%' or (j->'por_bairro')::text like '%Vila rara%')::text, 'false');
  out := out || pg_temp.chk('mem_bairro_sem_pequenos', pg_temp.sem_pequenos(j->'por_bairro')::text, 'true');
  -- faixas: 26-40: 6, 41-60: 6, 0-12: 3 (pequena) -> Outras faixas absorve o menor depois: 3 < 5, absorve 6 (primeiro dos menores)
  out := out || pg_temp.chk('mem_faixa_sem_pequenos', pg_temp.sem_pequenos(j->'por_faixa_etaria')::text, 'true');
  out := out || pg_temp.chk('mem_faixa_soma_15', (select sum((e->>'valor')::int) from jsonb_array_elements(j->'por_faixa_etaria') e)::text, '15');
  out := out || pg_temp.chk('mem_faixa_pequena_nao_sozinha', (select count(*) from jsonb_array_elements(j->'por_faixa_etaria') e where e->>'nome' = '0-12')::text, '0');
  -- crescimento: 12 meses; 5 este mes (ativos 1-5) + 2 inativos = 7; 7 ha ~65 dias; total 14
  out := out || pg_temp.chk('mem_crescimento_12_meses', jsonb_array_length(j->'crescimento')::text, '12');
  out := out || pg_temp.chk('mem_crescimento_mes_atual', (j->'crescimento'->11->>'novos'), '7');
  out := out || pg_temp.chk('mem_crescimento_total', (select sum((e->>'novos')::int) from jsonb_array_elements(j->'crescimento') e)::text, '14');

  -- ===== ministerios (A) =====
  j := public.relatorio_igreja_ministerios(c1);
  out := out || pg_temp.chk('min_ativos', j#>>'{totais,ativos}', '4');
  out := out || pg_temp.chk('min_com_membros', j#>>'{totais,com_membros}', '3');
  out := out || pg_temp.chk('min_vazios', j#>>'{totais,vazios}', '1');
  out := out || pg_temp.chk('min_sem_lider', j#>>'{totais,sem_lider}', '2');
  out := out || pg_temp.chk('min_membros_servindo', j#>>'{totais,membros_servindo}', '17');
  -- Grande 6, SemLider 5, Pequeno 2 -> Pequeno e pequeno, 2 < 5, absorve o menor seguinte (SemLider 5) = Outros ministerios 7
  out := out || pg_temp.chk('min_por_ministerio_grande', pg_temp.val(j->'por_ministerio', 'TESTE Min Grande'), '6');
  out := out || pg_temp.chk('min_por_ministerio_outros', pg_temp.val(j->'por_ministerio', 'Outros ministérios'), '7');
  out := out || pg_temp.chk('min_inativo_nao_aparece', ((j->'por_ministerio')::text like '%Inativo%')::text, 'false');
  out := out || pg_temp.chk('min_sem_pequenos', pg_temp.sem_pequenos(j->'por_ministerio')::text, 'true');

  -- ===== grupos 2ou+ (A) =====
  j := public.relatorio_igreja_grupos(c1);
  out := out || pg_temp.chk('grp_ativos', j#>>'{totais,ativos}', '2');
  out := out || pg_temp.chk('grp_membros_em_grupos', j#>>'{totais,membros_em_grupos}', '10');
  out := out || pg_temp.chk('grp_sem_lider', j#>>'{totais,sem_lider}', '1');
  out := out || pg_temp.chk('grp_potencial_lideranca', j#>>'{totais,potencial_lideranca}', '2');
  out := out || pg_temp.chk('grp_por_grupo', (j->'por_grupo')::text, '[{"nome": "2ou+ 1", "valor": 7}, {"nome": "2ou+ 2", "valor": 3}]');

  -- ===== eventos (A) =====
  j := public.relatorio_igreja_eventos(c1, hj - 5, hj + 5);
  out := out || pg_temp.chk('ev_total', j#>>'{totais,eventos}', '8');
  out := out || pg_temp.chk('ev_batizados_so_ativos_no_periodo', j#>>'{totais,batizados}', '7');
  out := out || pg_temp.chk('ev_por_tipo', (j->'por_tipo')::text,
    '[{"nome": "TESTE Culto", "valor": 3}, {"nome": "TESTE Batismo", "valor": 2}, {"nome": "TESTE Reuniao", "valor": 2}, {"nome": "Sem tipo", "valor": 1}]');
  out := out || pg_temp.chk('ev_periodo_ecoado', j#>>'{periodo,inicio}', (hj - 5)::text);
  j := public.relatorio_igreja_eventos(c1);
  out := out || pg_temp.chk('ev_periodo_padrao_mes_corrente', j#>>'{periodo,inicio}', date_trunc('month', hoje)::date::text);
  j := public.relatorio_igreja_eventos(c1, hj - 360, hj + 5);
  out := out || pg_temp.chk('ev_periodo_longo_inclui_antigo', j#>>'{totais,batizados}', '57');

  -- ===== igreja B: absorcao em cascata e isolamento =====
  j := public.relatorio_igreja_membros(c2);
  out := out || pg_temp.chk('B_ativos', j#>>'{totais,ativos}', '17');
  out := out || pg_temp.chk('B_alfa', pg_temp.val(j->'por_bairro', 'Alfa'), '9');
  out := out || pg_temp.chk('B_outros_absorveu_gama', pg_temp.val(j->'por_bairro', 'Outros bairros'), '8');
  out := out || pg_temp.chk('B_sem_pequenos', pg_temp.sem_pequenos(j->'por_bairro')::text, 'true');
  out := out || pg_temp.chk('B_sem_ministerios', public.relatorio_igreja_ministerios(c2)#>>'{totais,ativos}', '0');
  out := out || pg_temp.chk('B_sem_grupos', public.relatorio_igreja_grupos(c2)#>>'{totais,ativos}', '0');
  out := out || pg_temp.chk('B_sem_eventos', public.relatorio_igreja_eventos(c2, hj - 5, hj + 5)#>>'{totais,eventos}', '0');
  out := out || pg_temp.chk('B_nao_ve_dados_de_A', ((public.relatorio_igreja_membros(c2))::text like '%Centro%' or public.relatorio_igreja_ministerios(c2)::text like '%TESTE Min%')::text, 'false');

  -- ===== igreja vazia =====
  j := public.relatorio_igreja_membros(c3);
  out := out || pg_temp.chk('vazia_zeros', j#>>'{totais,ativos}' || '/' || (j#>>'{totais,inativos}'), '0/0');
  out := out || pg_temp.chk('vazia_bairro_vazio', (j->'por_bairro')::text, '[]');
  out := out || pg_temp.chk('vazia_faixas_zeradas', (select sum((e->>'valor')::int) from jsonb_array_elements(j->'por_faixa_etaria') e)::text, '0');
  out := out || pg_temp.chk('vazia_crescimento_12', jsonb_array_length(j->'crescimento')::text, '12');
  out := out || pg_temp.chk('vazia_eventos_batizados_nulo', public.relatorio_igreja_eventos(c3, hj - 5, hj + 5)#>>'{totais,batizados}', null);
  out := out || pg_temp.chk('vazia_grupos_lista_vazia', (public.relatorio_igreja_grupos(c3)->'por_grupo')::text, '[]');

  -- ===== escopo do link e resolver =====
  insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at)
    values (c1, 'TESTE link igreja', array['igreja_membros','igreja_eventos'], hash1, now() + interval '10 days') returning id into l1;
  insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at)
    values (c1, 'TESTE link estoque', array['estoque_saldo'], hash2, now() + interval '10 days') returning id into l2;
  out := out || pg_temp.chk('escopo_aceita_os_8', pg_temp.estado(format($$insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at)
    values (%L, 'TESTE oito', array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos','igreja_membros','igreja_ministerios','igreja_grupos','igreja_eventos'],
    sha256(convert_to('oito','UTF8')), now() + interval '10 days')$$, c1)), 'ok');
  out := out || pg_temp.chk('escopo_recusa_desconhecido', pg_temp.estado(format($$insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at)
    values (%L, 'TESTE x', array['membros'], sha256(convert_to('x1','UTF8')), now() + interval '10 days')$$, c1)), '23514');
  out := out || pg_temp.chk('escopo_recusa_vazio', pg_temp.estado(format($$insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at)
    values (%L, 'TESTE x', array[]::text[], sha256(convert_to('x2','UTF8')), now() + interval '10 days')$$, c1)), '23514');
  out := out || pg_temp.chk('acessos_aceita_igreja', pg_temp.estado(format($$insert into relatorio_links_acessos (link_id, church_id, relatorio) values (%L, %L, 'igreja_grupos')$$, l1, c1)), 'ok');
  out := out || pg_temp.chk('acessos_recusa_desconhecido', pg_temp.estado(format($$insert into relatorio_links_acessos (link_id, church_id, relatorio) values (%L, %L, 'membros')$$, l1, c1)), '23514');
  out := out || pg_temp.chk('resolver_libera_relatorio_do_escopo', (select count(*) from public.relatorio_link_resolver(hash1, repeat('a', 64), 'igreja_membros'))::text, '1');
  out := out || pg_temp.chk('resolver_igreja_fora_do_escopo_nega', (select count(*) from public.relatorio_link_resolver(hash1, repeat('b', 64), 'igreja_ministerios'))::text, '0');
  out := out || pg_temp.chk('resolver_link_de_estoque_nao_le_igreja', (select count(*) from public.relatorio_link_resolver(hash2, repeat('c', 64), 'igreja_membros'))::text, '0');

  -- ===== nada sensivel nas respostas =====
  foreach r in array array[c1::text, c2::text] loop
      for ja in select unnest(array[public.relatorio_igreja_membros(r::uuid), public.relatorio_igreja_ministerios(r::uuid),
                                    public.relatorio_igreja_grupos(r::uuid), public.relatorio_igreja_eventos(r::uuid, hj - 5, hj + 5)]) loop
        j := ja;
        out := out || pg_temp.chk('chaves_permitidas', (select count(*) from unnest(pg_temp.chaves(j)) kk where kk <> all (permitidas))::text, '0');
        out := out || pg_temp.chk('sem_uuid', (j::text ~ '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}')::text, 'false');
        out := out || pg_temp.chk('sem_arroba', (j::text like '%@%')::text, 'false');
    end loop;
  end loop;
  select count(*)::text into r from unnest(segredos) s
    where (public.relatorio_igreja_membros(c1)::text || public.relatorio_igreja_ministerios(c1)::text || public.relatorio_igreja_grupos(c1)::text
           || public.relatorio_igreja_eventos(c1, hj - 5, hj + 5)::text) like '%' || s || '%';
  out := out || pg_temp.chk('segredos_plantados_nao_vazam', r, '0');

  -- ===== igreja real (so verifica formato e a regra do 5; nada e impresso) =====
  j := public.relatorio_igreja_membros(bnu);
  out := out || pg_temp.chk('real_formato_ok', (j ? 'totais' and j ? 'por_bairro' and jsonb_array_length(j->'crescimento') = 12)::text, 'true');
  out := out || pg_temp.chk('real_bairro_sem_pequenos', pg_temp.sem_pequenos(j->'por_bairro')::text, 'true');
  out := out || pg_temp.chk('real_faixa_sem_pequenas', pg_temp.sem_pequenos(j->'por_faixa_etaria')::text, 'true');
  out := out || pg_temp.chk('real_ministerio_sem_pequenos', pg_temp.sem_pequenos(public.relatorio_igreja_ministerios(bnu)->'por_ministerio')::text, 'true');
  out := out || pg_temp.chk('real_sem_uuid_nem_arroba', ((j::text || public.relatorio_igreja_ministerios(bnu)::text || public.relatorio_igreja_grupos(bnu)::text
    || public.relatorio_igreja_eventos(bnu)::text) ~ '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|@)')::text, 'false');
  out := out || pg_temp.chk('real_grupos_sem_nome', ((public.relatorio_igreja_grupos(bnu)->'por_grupo')::text !~ '"nome": "(?!2ou\+ [0-9]+")')::text, 'true');

  raise exception 'RESULTADO:%', out;
end $t$;
