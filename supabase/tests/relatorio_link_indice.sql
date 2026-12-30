-- Teste da migration 20261230000004_relatorio_link_indice (o resolver aceita a chamada 'indice').
-- Roda no banco real e TUDO e desfeito (raise exception no fim). Cole a migration antes deste bloco, na mesma execucao
-- (ou rode sozinho se a migration ja estiver aplicada). Planta so uma igreja "TESTE ind" e hashes aleatorios.
-- Esperado: tudo PASS.
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

do $t$
declare
  c uuid; h1 bytea; h2 bytea; h3 bytea; hx bytea;
  ip1 text := repeat('1',64); ip2 text := repeat('2',64);
  out text := ''; r text;
begin
  insert into churches (name) values ('TESTE ind') returning id into c;
  h1 := sha256(convert_to('i1' || gen_random_uuid(), 'utf8'));
  h2 := sha256(convert_to('i2' || gen_random_uuid(), 'utf8'));
  h3 := sha256(convert_to('i3' || gen_random_uuid(), 'utf8'));
  hx := sha256(convert_to('ix' || gen_random_uuid(), 'utf8'));
  insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at) values (c, 'TESTE ind ok', array['estoque_saldo'], h1, now() + interval '10 days');
  insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at, created_at) values (c, 'TESTE ind exp', array['estoque_saldo'], h2, now() - interval '1 day', now() - interval '5 days');
  insert into relatorio_links (church_id, nome, escopo, token_hash, expires_at, revoked_at) values (c, 'TESTE ind rev', array['estoque_saldo'], h3, now() + interval '10 days', now());

  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, 'indice');
  out := out || pg_temp.chk('indice_link_valido', r, '1');
  select o_church_id::text = c::text into r from public.relatorio_link_resolver(h1, ip1, 'indice');
  out := out || pg_temp.chk('indice_devolve_a_igreja_do_link', r, 'true');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, 'estoque_saldo');
  out := out || pg_temp.chk('relatorio_do_escopo_segue_valendo', r, '1');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, 'patrimonio_resumo');
  out := out || pg_temp.chk('relatorio_fora_do_escopo_segue_negado', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, 'INDICE');
  out := out || pg_temp.chk('indice_e_case_sensitive', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, 'indice ');
  out := out || pg_temp.chk('indice_com_espaco_negado', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h1, ip1, null);
  out := out || pg_temp.chk('relatorio_nulo_negado', r, '0');

  select count(*)::text into r from public.relatorio_link_resolver(h2, ip2, 'indice');
  out := out || pg_temp.chk('indice_link_expirado', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(h3, ip2, 'indice');
  out := out || pg_temp.chk('indice_link_revogado', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(hx, ip2, 'indice');
  out := out || pg_temp.chk('indice_token_inexistente', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver(null, ip2, 'indice');
  out := out || pg_temp.chk('indice_hash_nulo', r, '0');
  select count(*)::text into r from public.relatorio_link_resolver('\x0102'::bytea, ip2, 'indice');
  out := out || pg_temp.chk('indice_hash_curto', r, '0');

  select acessos::text into r from relatorio_links where token_hash = h1;
  out := out || pg_temp.chk('acessos_contados_so_dos_sucessos', r, '3');
  select count(*)::text into r from relatorio_links_acessos where relatorio = 'indice' and link_id = (select id from relatorio_links where token_hash = h1);
  out := out || pg_temp.chk('acesso_indice_registrado', r, '2');
  select acessos::text into r from relatorio_links where token_hash = h2;
  out := out || pg_temp.chk('expirado_sem_acesso_contado', r, '0');

  select count(*)::text into r from (select 1 from pg_proc p where p.oid = 'public.relatorio_link_resolver(bytea,text,text)'::regprocedure
    and p.prosecdef and p.proconfig @> array['search_path=public, pg_temp']) x;
  out := out || pg_temp.chk('resolver_segue_secdef_com_search_path', r, '1');
  out := out || pg_temp.chk('anon_authenticated_sem_execute',
    (has_function_privilege('anon', 'public.relatorio_link_resolver(bytea,text,text)', 'execute')
      or has_function_privilege('authenticated', 'public.relatorio_link_resolver(bytea,text,text)', 'execute'))::text, 'false');
  out := out || pg_temp.chk('service_role_executa', has_function_privilege('service_role', 'public.relatorio_link_resolver(bytea,text,text)', 'execute')::text, 'true');

  raise exception 'RESULTADO:%', out;
end $t$;
