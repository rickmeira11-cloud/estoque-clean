-- Teste da view product_location_balance com security_invoker (migration 20261221000003_view_saldo_security_invoker).
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception; o "erro" final e o resultado.
-- Dados plantados (example.invalid). O usuario "so da TBO" e criado desativando, DENTRO do rollback, o vinculo dele com a BNU.
-- Para testar ANTES de aplicar, cole a migration 000003 antes deste bloco, na mesma execucao.
--
-- Esperado DEPOIS da migration: tudo PASS.
-- Esperado ANTES: FALHAM view_security_invoker, admin_bnu_linhas e admin_bnu_ve_produto_tbo (hoje ve a TBO tambem),
--   so_tbo_* e sem_vinculo_* (veem tudo). Passam: super_admin_*, anon_bloqueado, acl_inalterada, caminho_do_gatilho_*.
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid;
  adm uuid; tbou uuid; sup uuid; semvinc uuid := gen_random_uuid();
  pa uuid; pb uuid; l1 uuid; l3 uuid;
  out text := ''; r text; r1 text; r2 text;
  total int; exp_bnu int; exp_tbou int; got_all int; got_pa int; got_pb int; q int;
  pers text; pid uuid; expected_all int; expected_pa int; expected_pb int;
  t0 timestamptz; ms numeric;
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id
    where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu
      and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into tbou from profiles p join user_churches uc on uc.user_id=p.id
    where p.is_active and uc.is_active and uc.church_id=tbo and p.role<>'super_admin' order by p.id limit 1;
  select p.id into sup from profiles p where p.role='super_admin' and p.is_active limit 1;

  -- vira usuario "so da TBO" (desfeito no rollback)
  update user_churches set is_active=false where user_id=tbou and church_id=bnu;

  -- plantio: um produto com saldo em cada igreja
  insert into products(church_id,name) values (bnu,'Teste Invoker A example.invalid') returning id into pa;
  insert into products(church_id,name) values (tbo,'Teste Invoker B example.invalid') returning id into pb;
  insert into locations(church_id,name) values (bnu,'Invoker Deposito 1 example.invalid') returning id into l1;
  insert into locations(church_id,name) values (tbo,'Invoker Deposito 3 example.invalid') returning id into l3;
  insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'in',10);
  insert into stock_movements(church_id,product_id,location_id,type,quantity) values (tbo,pb,l3,'in',6);

  -- o que cada persona DEVE ver (calculado como postgres, sem RLS)
  select count(*) into total from product_location_balance;
  select count(*) into exp_bnu from product_location_balance where church_id=bnu;
  select count(*) into exp_tbou from product_location_balance where church_id in (select church_id from user_churches where user_id=tbou and is_active);

  foreach pers in array array['ADMIN_BNU','SO_TBO','SEM_VINCULO','SUPER_ADMIN'] loop
    pid := case pers when 'ADMIN_BNU' then adm when 'SO_TBO' then tbou when 'SEM_VINCULO' then semvinc else sup end;
    perform set_config('request.jwt.claims', json_build_object('sub', pid, 'role','authenticated')::text, true);
    set local role authenticated;
    select count(*), count(*) filter (where product_id=pa), count(*) filter (where product_id=pb) into got_all, got_pa, got_pb from product_location_balance;
    reset role;
    expected_all := case pers when 'ADMIN_BNU' then exp_bnu when 'SO_TBO' then exp_tbou when 'SEM_VINCULO' then 0 else total end;
    expected_pa  := case pers when 'ADMIN_BNU' then 1 when 'SO_TBO' then 0 when 'SEM_VINCULO' then 0 else 1 end;
    expected_pb  := case pers when 'ADMIN_BNU' then 0 when 'SO_TBO' then 1 when 'SEM_VINCULO' then 0 else 1 end;
    out := out || pg_temp.chk(lower(pers) || '_linhas', got_all::text, expected_all::text);
    out := out || pg_temp.chk(lower(pers) || '_ve_produto_bnu', got_pa::text, expected_pa::text);
    out := out || pg_temp.chk(lower(pers) || '_ve_produto_tbo', got_pb::text, expected_pb::text);
  end loop;

  -- anon: sem acesso
  begin
    set local role anon; perform count(*) from product_location_balance; r := 'LEU';
  exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'erro:' || sqlerrm; end;
  reset role;
  out := out || pg_temp.chk('anon_bloqueado', r, 'bloqueado');

  -- opcao da view e ACL inalterada
  out := out || pg_temp.chk('view_security_invoker',
    (select coalesce(reloptions::text,'') like '%security_invoker=true%' from pg_class where oid='public.product_location_balance'::regclass)::text, 'true');
  out := out || pg_temp.chk('acl_inalterada', (select relacl::text from pg_class where oid='public.product_location_balance'::regclass),
    '{postgres=arwdDxtm/postgres,authenticated=rm/postgres}');

  -- caminho do gatilho (SECURITY DEFINER): operador autenticado grava saida e e barrado por saldo
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  begin insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'out',3); r1 := 'ok';
  exception when others then r1 := 'erro:' || sqlerrm; end;
  begin insert into stock_movements(church_id,product_id,location_id,type,quantity) values (bnu,pa,l1,'out',100); r2 := 'PERMITIDO';
  exception when others then r2 := sqlerrm; end;
  reset role;
  out := out || pg_temp.chk('caminho_do_gatilho_saida_ok', r1, 'ok');
  out := out || pg_temp.chk('caminho_do_gatilho_saldo_insuficiente', r2, 'Saldo insuficiente. Disponível: 7, Solicitado: 100');
  select quantity into q from products where id=pa;
  out := out || pg_temp.chk('caminho_do_gatilho_saldo_total', q::text, '7');

  -- custo da consulta (informativo; nao e PASS/FAIL): admin da BNU le a view inteira
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  t0 := clock_timestamp(); perform count(*) from product_location_balance; ms := round((extract(epoch from clock_timestamp() - t0) * 1000)::numeric, 1);
  reset role;
  out := out || ' [info] leitura_completa_admin_bnu_ms=' || ms || ' linhas_total=' || total;

  raise exception 'RESULTADO %', out;
end $t$;
