-- Teste da migration 20261230000002_relatorio_links (link secreto dos relatorios publicos, etapa 1).
-- Roda no banco real e TUDO e desfeito (raise exception no fim). Cole a migration antes deste bloco, na mesma execucao.
-- Planta so dados de teste ("TESTE rel ...") e hashes aleatorios; nada de pessoa real e nenhum id e impresso.
-- Esperado: tudo PASS (SKIP so se nao houver super_admin ativo no banco).
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

-- executa sql como a persona (anon/authenticated) e devolve o 1o valor, ou ERR:<sqlstate>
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

-- executa como o dono e devolve 'ok' ou o sqlstate do erro
create function pg_temp.estado(p_sql text) returns text language plpgsql as $f$
begin execute p_sql; return 'ok';
exception when others then return sqlstate; end $f$;

do $t$
declare
  bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid; adm_b uuid; adm_t uuid; sup uuid;
  h1 bytea; h2 bytea; h3 bytea; h4 bytea; h5 bytea; hx bytea := '\x010203';
  l1 uuid; l2 uuid; l3 uuid; l4 uuid; l5 uuid;
  ip1 text := repeat('a',64); ip2 text := repeat('b',64); ip3 text := repeat('c',64); ip4 text := repeat('d',64); ip5 text := repeat('e',64); ip6 text := repeat('f',64);
  out text := ''; r text; n int; i int; q timestamptz;
  esc text[] := array['estoque_saldo','patrimonio_resumo'];
  fns text[] := array['public._relatorio_pode_gerir(uuid,uuid)','public.relatorio_link_criar(uuid,text,text[],integer,bytea,uuid)',
    'public.relatorio_link_revogar(uuid,uuid)','public.relatorio_link_renovar(uuid,integer,uuid)','public.relatorio_link_resolver(bytea,text,text)'];
begin
  select id into tbo from churches where name = 'POIEMA TBO';
  select p.id into adm_b from profiles p join user_churches uc on uc.user_id = p.id
    where p.role = 'admin' and p.is_active and uc.is_active and uc.church_id = bnu
      and not exists (select 1 from user_churches x where x.user_id = p.id and x.is_active and x.church_id = tbo) limit 1;
  -- a unica admin da TBO tambem e vinculada a BNU: nesta transacao (desfeita no fim) o vinculo dela com a BNU fica inativo
  select p.id into adm_t from profiles p join user_churches uc on uc.user_id = p.id
    where p.role = 'admin' and p.is_active and uc.is_active and uc.church_id = tbo limit 1;
  update user_churches set is_active = false where user_id = adm_t and church_id = bnu;
  select p.id into sup from profiles p where p.role = 'super_admin' and p.is_active limit 1;
  out := out || pg_temp.chk('personas', (adm_b is not null and adm_t is not null and tbo is not null)::text, 'true');

  h1 := sha256(convert_to('t1' || gen_random_uuid(), 'utf8')); h2 := sha256(convert_to('t2' || gen_random_uuid(), 'utf8'));
  h3 := sha256(convert_to('t3' || gen_random_uuid(), 'utf8')); h4 := sha256(convert_to('t4' || gen_random_uuid(), 'utf8'));
  h5 := sha256(convert_to('t5' || gen_random_uuid(), 'utf8'));

  -- ===== estrutura e permissoes =====
  select count(*)::text into r from pg_class c where c.relnamespace = 'public'::regnamespace
    and c.relname in ('relatorio_links','relatorio_links_acessos','relatorio_links_tentativas') and c.relrowsecurity;
  out := out || pg_temp.chk('rls_ligado_nas_3', r, '3');
  select count(*)::text into r from unnest(fns) f
    where has_function_privilege('anon', f::regprocedure, 'execute') or has_function_privilege('authenticated', f::regprocedure, 'execute');
  out := out || pg_temp.chk('anon_authenticated_sem_execute', r, '0');
  select count(*)::text into r from unnest(fns) f where not has_function_privilege('service_role', f::regprocedure, 'execute');
  out := out || pg_temp.chk('service_role_executa_as_5', r, '0');
  select count(*)::text into r from pg_proc p where p.oid = any (select f::regprocedure::oid from unnest(fns) f)
    and (not p.prosecdef or not exists (select 1 from unnest(p.proconfig) c where c = 'search_path=public, pg_temp'));
  out := out || pg_temp.chk('secdef_e_search_path_fixo', r, '0');
  select string_agg(column_name, ',' order by ordinal_position) into r from information_schema.columns
    where table_schema = 'public' and table_name = 'relatorio_links_acessos';
  out := out || pg_temp.chk('acessos_sem_ip_completo', r, 'id,link_id,church_id,acessado_em,relatorio,ip_hash');
  out := out || pg_temp.chk('resolver_nao_devolve_hash', (pg_get_function_result('public.relatorio_link_resolver(bytea,text,text)'::regprocedure) ilike '%hash%' or
    pg_get_function_result('public.relatorio_link_resolver(bytea,text,text)'::regprocedure) ilike '%token%')::text, 'false');

  -- ===== criar =====
  l1 := public.relatorio_link_criar(bnu, '  TESTE rel bnu  ', esc, 30, h1, adm_b);
  l2 := public.relatorio_link_criar(tbo, 'TESTE rel tbo', array['estoque_saldo'], 30, h2, adm_t);
  out := out || pg_temp.chk('criar_admin_ok', (l1 is not null and l2 is not null)::text, 'true');
  select nome into r from relatorio_links where id = l1;
  out := out || pg_temp.chk('nome_aparado', r, 'TESTE rel bnu');
  select (expires_at between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour')::text into r from relatorio_links where id = l1;
  out := out || pg_temp.chk('validade_30_dias', r, 'true');
  out := out || pg_temp.chk('criar_admin_de_outra_igreja', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,30,%L,%L)', bnu, 'x', esc, h5, adm_t)), '42501');
  out := out || pg_temp.chk('criar_sem_usuario', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,30,%L,null)', bnu, 'x', esc, h5)), '42501');
  out := out || pg_temp.chk('criar_dias_0', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,0,%L,%L)', bnu, 'x', esc, h5, adm_b)), '22023');
  out := out || pg_temp.chk('criar_dias_91', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,91,%L,%L)', bnu, 'x', esc, h5, adm_b)), '22023');
  out := out || pg_temp.chk('criar_escopo_invalido', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,30,%L,%L)', bnu, 'x', array['membros'], h5, adm_b)), '23514');
  out := out || pg_temp.chk('criar_escopo_vazio', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,30,%L,%L)', bnu, 'x', '{}'::text[], h5, adm_b)), '23514');
  out := out || pg_temp.chk('criar_hash_curto', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,30,%L,%L)', bnu, 'x', esc, hx, adm_b)), '23514');
  out := out || pg_temp.chk('criar_nome_vazio', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,30,%L,%L)', bnu, '   ', esc, h5, adm_b)), '23514');
  out := out || pg_temp.chk('criar_hash_repetido', pg_temp.estado(format('select public.relatorio_link_criar(%L,%L,%L,30,%L,%L)', bnu, 'x', esc, h1, adm_b)), '23505');
  if sup is not null then
    out := out || pg_temp.chk('criar_super_admin', (public.relatorio_link_criar(bnu, 'TESTE rel super', esc, 7, h5, sup) is not null)::text, 'true');
    delete from relatorio_links where token_hash = h5;
  else out := out || ' criar_super_admin=SKIP'; end if;

  -- ===== leitura por persona (RLS + permissao por coluna) =====
  out := out || pg_temp.chk('anon_le_links', pg_temp.como('anon', null, 'select count(*) from public.relatorio_links'), 'ERR:42501');
  out := out || pg_temp.chk('anon_le_acessos', pg_temp.como('anon', null, 'select count(*) from public.relatorio_links_acessos'), 'ERR:42501');
  out := out || pg_temp.chk('anon_executa_resolver', pg_temp.como('anon', null, format('select count(*) from public.relatorio_link_resolver(%L,%L,%L)', h1, ip1, 'estoque_saldo')), 'ERR:42501');
  out := out || pg_temp.chk('admin_ve_so_a_propria_igreja', pg_temp.como('authenticated', adm_b, format('select count(*) from public.relatorio_links where church_id = %L', bnu)), '1');
  out := out || pg_temp.chk('admin_nao_ve_outra_igreja', pg_temp.como('authenticated', adm_b, format('select count(*) from public.relatorio_links where church_id = %L', tbo)), '0');
  out := out || pg_temp.chk('outra_igreja_nao_ve_a_minha', pg_temp.como('authenticated', adm_t, format('select count(*) from public.relatorio_links where church_id = %L', bnu)), '0');
  out := out || pg_temp.chk('token_hash_negado', pg_temp.como('authenticated', adm_b, 'select token_hash::text from public.relatorio_links limit 1'), 'ERR:42501');
  out := out || pg_temp.chk('select_estrela_negado', pg_temp.como('authenticated', adm_b, 'select count(*) from (select * from public.relatorio_links) x'), 'ERR:42501');
  out := out || pg_temp.chk('colunas_permitidas_ok', pg_temp.como('authenticated', adm_b, 'select count(id) from public.relatorio_links where nome is not null'), '1');
  out := out || pg_temp.chk('authenticated_insere', pg_temp.como('authenticated', adm_b, format('insert into public.relatorio_links(church_id,nome,escopo,token_hash,expires_at) values (%L,%L,%L,%L,now()+interval ''1 day'')', bnu, 'x', esc, h5)), 'ERR:42501');
  out := out || pg_temp.chk('authenticated_atualiza', pg_temp.como('authenticated', adm_b, format('update public.relatorio_links set expires_at = now() + interval ''80 days'' where id = %L', l1)), 'ERR:42501');
  out := out || pg_temp.chk('authenticated_apaga', pg_temp.como('authenticated', adm_b, format('delete from public.relatorio_links where id = %L', l1)), 'ERR:42501');
  out := out || pg_temp.chk('authenticated_tentativas', pg_temp.como('authenticated', adm_b, 'select count(*) from public.relatorio_links_tentativas'), 'ERR:42501');
  out := out || pg_temp.chk('authenticated_executa_criar', pg_temp.como('authenticated', adm_b, format('select public.relatorio_link_criar(%L,%L,%L,30,%L,%L)', bnu, 'x', esc, h5, adm_b)), 'ERR:42501');
  out := out || pg_temp.chk('authenticated_executa_revogar', pg_temp.como('authenticated', adm_b, format('select public.relatorio_link_revogar(%L,%L)', l1, adm_b)), 'ERR:42501');
  out := out || pg_temp.chk('authenticated_executa_resolver', pg_temp.como('authenticated', adm_b, format('select count(*) from public.relatorio_link_resolver(%L,%L,%L)', h1, ip1, 'estoque_saldo')), 'ERR:42501');

  -- ===== resolver: isolamento entre igrejas e resposta unica =====
  select o_church_id::text into r from public.relatorio_link_resolver(h1, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('token_bnu_le_bnu', r, bnu::text);
  select o_church_id::text into r from public.relatorio_link_resolver(h2, ip2, 'estoque_saldo');
  out := out || pg_temp.chk('token_tbo_le_tbo', r, tbo::text);
  select count(*)::text into r from public.relatorio_link_resolver(h2, ip2, 'patrimonio_resumo');
  out := out || pg_temp.chk('tbo_fora_do_escopo', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, 'estoque_movimentacoes');
  out := out || pg_temp.chk('bnu_fora_do_escopo', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, 'membros');
  out := out || pg_temp.chk('relatorio_inexistente', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h3, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('token_inexistente', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(hx, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('token_malformado', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(null, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('token_nulo', r, '0');

  -- expirado e revogado
  l3 := public.relatorio_link_criar(bnu, 'TESTE rel expirado', esc, 30, h3, adm_b);
  update relatorio_links set created_at = now() - interval '3 days', expires_at = now() - interval '1 day' where id = l3;
  select count(*)::text into r from public.relatorio_link_resolver(h3, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('token_expirado', r, '0');
  l4 := public.relatorio_link_criar(bnu, 'TESTE rel revogado', esc, 30, h4, adm_b);
  select count(*)::text into r from public.relatorio_link_resolver(h4, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('antes_de_revogar', r, '1');
  out := out || pg_temp.chk('revogar_outra_igreja', pg_temp.estado(format('select public.relatorio_link_revogar(%L,%L)', l4, adm_t)), '42501');
  out := out || pg_temp.chk('revogar_ok', public.relatorio_link_revogar(l4, adm_b)::text, 'true');
  out := out || pg_temp.chk('revogar_de_novo', public.relatorio_link_revogar(l4, adm_b)::text, 'false');
  select count(*)::text into r from public.relatorio_link_resolver(h4, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('token_revogado', r, '0');

  -- contador e registro de acessos: so as liberacoes contam (bnu: 1 de l1 + 1 de l4 antes de revogar)
  select acessos::text into r from relatorio_links where id = l1;
  out := out || pg_temp.chk('acessos_l1', r, '1');
  select count(*)::text into r from relatorio_links_acessos where link_id = l1 and relatorio = 'estoque_saldo' and ip_hash = ip1;
  out := out || pg_temp.chk('registro_de_acesso', r, '1');
  select (last_access_at is not null)::text into r from relatorio_links where id = l1;
  out := out || pg_temp.chk('last_access_at', r, 'true');
  out := out || pg_temp.chk('admin_ve_acessos_da_sua_igreja', pg_temp.como('authenticated', adm_b, format('select count(*) from public.relatorio_links_acessos where church_id = %L', bnu)), '2');
  out := out || pg_temp.chk('outra_igreja_nao_ve_acessos', pg_temp.como('authenticated', adm_t, format('select count(*) from public.relatorio_links_acessos where church_id = %L', bnu)), '0');

  -- renovar
  out := out || pg_temp.chk('renovar_91', pg_temp.estado(format('select public.relatorio_link_renovar(%L,91,%L)', l1, adm_b)), '22023');
  out := out || pg_temp.chk('renovar_outra_igreja', pg_temp.estado(format('select public.relatorio_link_renovar(%L,30,%L)', l1, adm_t)), '42501');
  q := public.relatorio_link_renovar(l3, 60, adm_b);  -- expirado volta a valer (nao esta revogado)
  out := out || pg_temp.chk('renovar_expirado', (q between now() + interval '59 days 23 hours' and now() + interval '60 days 1 hour')::text, 'true');
  select count(*)::text into r from public.relatorio_link_resolver(h3, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('expirado_renovado_volta', r, '1');
  out := out || pg_temp.chk('renovar_revogado', coalesce(public.relatorio_link_renovar(l4, 30, adm_b)::text, 'null'), 'null');
  select (renovado_em is not null)::text into r from relatorio_links where id = l3;
  out := out || pg_temp.chk('renovado_em_gravado', r, 'true');
  out := out || pg_temp.chk('check_90_dias_do_banco', pg_temp.estado(format('update public.relatorio_links set expires_at = now() + interval ''91 days'' where id = %L', l3)), '23514');

  -- ===== limite de tentativas =====
  for i in 1..10 loop
    perform 1 from public.relatorio_link_resolver(sha256(convert_to('x' || i || gen_random_uuid(), 'utf8')), ip3, 'estoque_saldo');
  end loop;
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip3, 'estoque_saldo');
  out := out || pg_temp.chk('ip_bloqueado_apos_10_falhas', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip4, 'estoque_saldo');
  out := out || pg_temp.chk('outro_ip_segue_livre', r, '1');
  for i in 1..120 loop
    perform 1 from public.relatorio_link_resolver(h1, ip5, 'estoque_saldo');
  end loop;
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip5, 'estoque_saldo');
  out := out || pg_temp.chk('ip_bloqueado_acima_de_120_por_min', r, '0');
  insert into relatorio_links_tentativas (chave, janela, total) values ('tk:' || l2, date_trunc('minute', now()), 600)
    on conflict (chave, janela) do update set total = 600;
  select count(*)::text into r from public.relatorio_link_resolver(h2, ip6, 'estoque_saldo');
  out := out || pg_temp.chk('link_bloqueado_acima_de_600_por_min', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip6, 'estoque_saldo');
  out := out || pg_temp.chk('outro_link_segue_livre', r, '1');

  raise exception 'RESULTADO:%', out;
end $t$;
