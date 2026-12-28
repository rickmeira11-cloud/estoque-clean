-- Teste da migration 20261228000001_trigger_functions_search_path (9 funcoes de gatilho).
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception; o "erro" final e o resultado.
-- Dados plantados com "example.invalid" no nome; nada real e gravado.
-- Para testar ANTES de aplicar, cole a migration antes deste bloco, na mesma execucao (o DDL tambem e desfeito).
--
-- ATENCAO (sequences): nextval nao volta atras com rollback. Por isso este teste NAO insere em store_accounts, store_stock_entries,
-- store_orders, store_payables/store_receivables nem em store_products sem product_number: cada insercao consumiria um numero real
-- de producao e deixaria buraco na numeracao. As 5 generate_* sao provadas de forma estatica (a sequence citada no corpo resolve com
-- o search_path novo). store_products e plantado COM product_number explicito (a funcao so chama nextval quando e nulo).
--
-- Resultado esperado DEPOIS da migration: tudo PASS.
-- ANTES da migration: so config_<funcao> (9 linhas) dao FAIL.
create function pg_temp.chk(label text, got text, want text) returns text language sql as
$$ select ' ' || label || '=' || case when got is not distinct from want then 'PASS' else 'FAIL(obtido=' || coalesce(got,'null') || ' esperado=' || coalesce(want,'null') || ')' end $$;

do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831';
  out text := ''; f text; r text; n int; q int; v numeric; ts timestamptz;
  sp uuid; sl uuid; pr uuid; lo uuid; pl uuid; it uuid;
  md5s jsonb := '{
    "generate_account_number":"b49174f6103a7ed38246c430e51c222a",
    "generate_entry_number":"79cbfaf052d8ffc737ec515c2fbd69b8",
    "generate_financial_number":"315281c3be4a72af7095b98df12317b6",
    "generate_order_number":"85011050d0723ecbde0cf028755a6f40",
    "generate_product_number":"2a7fadaa21a3fe818965743934977edf",
    "update_sale_total":"c4df9cbd7b7af6680145958bf0ed16d4",
    "update_store_product_quantity":"97d4750b8733a76ae6ca9a09f5cab562",
    "set_updated_at":"3dab86e0e7a8182d101716661053ad83",
    "set_product_location_updated_at":"3dab86e0e7a8182d101716661053ad83"}';
  seqs jsonb := '{
    "generate_account_number":"store_account_number_seq",
    "generate_entry_number":"store_entry_number_seq",
    "generate_financial_number":"store_financial_number_seq",
    "generate_order_number":"store_order_number_seq",
    "generate_product_number":"store_product_number_seq"}';
begin
  -- 1) configuracao, corpo identico, nao e SECURITY DEFINER, sem EXECUTE para anon
  for f in select jsonb_object_keys(md5s) loop
    select (exists(select 1 from unnest(p.proconfig) c where c = 'search_path=public, pg_temp'))::text into r
      from pg_proc p where p.proname=f and p.pronamespace='public'::regnamespace;
    out := out || pg_temp.chk('config_' || f, r, 'true');
    select md5(p.prosrc) into r from pg_proc p where p.proname=f and p.pronamespace='public'::regnamespace;
    out := out || pg_temp.chk('corpo_' || f, r, md5s->>f);
    select (p.prosecdef or has_function_privilege('anon', p.oid, 'execute'))::text into r
      from pg_proc p where p.proname=f and p.pronamespace='public'::regnamespace;
    out := out || pg_temp.chk('invoker_sem_anon_' || f, r, 'false');
  end loop;

  -- 2) as 5 generate_*: com o search_path novo, a sequence citada no corpo resolve (sem consumir numero)
  set local search_path = public, pg_temp;
  for f in select jsonb_object_keys(seqs) loop
    select (to_regclass(seqs->>f) is not null)::text into r;
    out := out || pg_temp.chk('sequence_resolve_' || f, r, 'true');
  end loop;
  -- ... e o corpo de cada uma realmente cita essa sequence
  for f in select jsonb_object_keys(seqs) loop
    select (p.prosrc like '%' || (seqs->>f) || '%')::text into r from pg_proc p where p.proname=f and p.pronamespace='public'::regnamespace;
    out := out || pg_temp.chk('sequence_citada_' || f, r, 'true');
  end loop;

  -- 3) gatilhos que nao consomem sequence, exercitados COM search_path do chamador sem "public" (nomes qualificados abaixo)
  set local search_path = pg_catalog, pg_temp;

  -- set_updated_at (churches, store_products) e update_sale_total + update_store_product_quantity (store_sale_items)
  update public.churches set updated_at = '2000-01-01'::timestamptz where id = bnu;
  select (updated_at = now())::text into r from public.churches where id = bnu;
  out := out || pg_temp.chk('set_updated_at_churches', r, 'true');

  insert into public.store_products(church_id, name, product_number, quantity)
    values (bnu, 'Teste Gatilho example.invalid', 2147483000, 5) returning id into pr;
  update public.store_products set updated_at = '2000-01-01'::timestamptz where id = pr;
  select (updated_at = now())::text into r from public.store_products where id = pr;
  out := out || pg_temp.chk('set_updated_at_store_products', r, 'true');

  insert into public.store_sales(church_id, payment_method) values (bnu, 'dinheiro') returning id into sl;
  insert into public.store_sale_items(sale_id, product_id, quantity, unit_price) values (sl, pr, 2, 10) returning id into it;
  select subtotal into v from public.store_sale_items where id = it;
  select total into n from public.store_sales where id = sl;
  out := out || pg_temp.chk('update_sale_total', n::text, v::int::text);
  select quantity into q from public.store_products where id = pr;
  out := out || pg_temp.chk('baixa_estoque_store', q::text, '3');
  -- piso em zero (GREATEST): outra venda maior que o saldo
  insert into public.store_sale_items(sale_id, product_id, quantity, unit_price) values (sl, pr, 10, 10);
  select quantity into q from public.store_products where id = pr;
  out := out || pg_temp.chk('baixa_estoque_piso_zero', q::text, '0');
  select total into n from public.store_sales where id = sl;
  out := out || pg_temp.chk('update_sale_total_soma_itens', n::text, (select sum(subtotal)::int::text from public.store_sale_items where sale_id = sl));

  -- set_product_location_updated_at (product_locations)
  insert into public.products(church_id, name) values (bnu, 'Teste Gatilho Local example.invalid') returning id into sp;
  insert into public.locations(church_id, name) values (bnu, 'Deposito example.invalid') returning id into lo;
  insert into public.product_locations(church_id, product_id, location_id) values (bnu, sp, lo) returning id into pl;
  update public.product_locations set updated_at = '2000-01-01'::timestamptz where id = pl;
  select (updated_at = now())::text into r from public.product_locations where id = pl;
  out := out || pg_temp.chk('set_product_location_updated_at', r, 'true');

  -- set_updated_at tambem em products (estoque)
  update public.products set updated_at = '2000-01-01'::timestamptz where id = sp;
  select (updated_at = now())::text into r from public.products where id = sp;
  out := out || pg_temp.chk('set_updated_at_products', r, 'true');

  raise exception 'RESULTADO %', out;
end $t$;
