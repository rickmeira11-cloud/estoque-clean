-- Teste: anon sem privilegio em tabelas e funcoes de public (migrations 07-10); logado/service_role continuam funcionando.
-- Tudo e desfeito (raise exception no fim). Para testar ANTES de aplicar, cole as migrations 07-10 antes do bloco (mesma chamada).
-- Esperado: anon_tabelas=0 anon_funcoes=0 politicas_sem_exec=[] anon_permitido=[ ] ; admin members>0 ministry>0 uc>0 integracoes=ok;
--           viewer members=0 ministry=0; service members>0; signup profile=1; estoque_auth=true. 'PERMITIDO' ou lista nao vazia = falha.
-- patrimonio*: anon bloqueado; admin e viewer leem (patrimonio>0, leitura por vinculo ativo); service ve tudo; is_church_member nao executavel por anon.
-- Exclui do teste de funcoes o grupo unaccent* (dono supabase_admin; nao revogavel pelo postgres).
-- Nao use e-mails reais: o repositorio e publico.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; adm uuid; vw uuid; t text; n int; out text := ''; ruim text := ''; novo uuid := gen_random_uuid();
begin
  select count(*) into n from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v','m','p')
    and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update')
         or has_table_privilege('anon', c.oid, 'delete') or has_table_privilege('anon', c.oid, 'truncate'));
  out := 'anon_tabelas=' || n;
  select count(*) into n from pg_proc p where p.pronamespace='public'::regnamespace and p.prokind='f' and p.proname not like 'unaccent%'
    and has_function_privilege('anon', p.oid, 'execute');
  out := out || ' anon_funcoes=' || n;
  select coalesce(string_agg(distinct x.fn, ','), '') into ruim from (
    select n2.nspname||'.'||p.proname fn from pg_depend d join pg_policy po on po.oid=d.objid and d.classid='pg_policy'::regclass
    join pg_proc p on p.oid=d.refobjid and d.refclassid='pg_proc'::regclass join pg_namespace n2 on n2.oid=p.pronamespace
    where not has_function_privilege('authenticated', p.oid, 'execute')) x;
  out := out || ' politicas_sem_exec=[' || ruim || ']';
  ruim := '';
  set local role anon;
  foreach t in array array['churches','event_types','physical_inventories','user_churches','store_banks','store_products','members','ministry_members','profiles','products','patrimonio','patrimonio_manutencoes','patrimonio_movimentacoes','patrimonio_pending_changes'] loop
    begin execute format('select count(*) from public.%I', t); ruim := ruim || ' ' || t;
    exception when insufficient_privilege then null; end;
  end loop;
  begin perform public.get_my_profile(); ruim := ruim || ' fn:get_my_profile'; exception when insufficient_privilege then null; end;
  begin perform public.is_admin(); ruim := ruim || ' fn:is_admin'; exception when insufficient_privilege then null; end;
  begin perform public.is_church_member(gen_random_uuid()); ruim := ruim || ' fn:is_church_member'; exception when insufficient_privilege then null; end;
  begin perform public.is_church_operator(gen_random_uuid()); ruim := ruim || ' fn:is_church_operator'; exception when insufficient_privilege then null; end;
  begin perform public.increment_stock(gen_random_uuid(), 1); ruim := ruim || ' fn:increment_stock'; exception when insufficient_privilege then null; end;
  reset role;
  out := out || ' anon_permitido=[' || ruim || ' ]';

  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu order by p.id limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from members; out := out || ' | admin members=' || n;
  select count(*) into n from ministry_members; out := out || ' ministry=' || n;
  select count(*) into n from user_churches; out := out || ' uc=' || n;
  select count(*) into n from patrimonio; out := out || ' patrimonio=' || n;
  begin perform public.integracoes_status(); out := out || ' integracoes=ok'; exception when others then out := out || ' integracoes=ERRO ' || sqlstate; end;
  begin perform public.get_my_profile(), public.get_my_role(), public.get_my_church_id(), public.get_my_church(), public.is_admin(), public.is_church_member(bnu); out := out || ' helpers=ok'; exception when others then out := out || ' helpers=ERRO ' || sqlstate; end;
  begin perform public.decrement_stock(gen_random_uuid(), 0); out := out || ' estoque_auth=ok'; exception when others then out := out || ' estoque_auth=ERRO ' || sqlstate; end;
  reset role;

  -- viewer simulado: rebaixa o perfil dentro da transacao
  update profiles set role='viewer' where id=adm;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from members; out := out || ' | viewer members=' || n;
  select count(*) into n from ministry_members; out := out || ' ministry=' || n;
  select count(*) into n from patrimonio; out := out || ' patrimonio=' || n;
  reset role;

  -- service_role
  perform set_config('request.jwt.claims', json_build_object('role','service_role')::text, true);
  set local role service_role;
  select count(*) into n from members; out := out || ' | service members=' || n;
  select count(*) into n from patrimonio; out := out || ' patrimonio=' || n;
  begin perform public.decrement_stock(gen_random_uuid(), 0); out := out || ' estoque_svc=ok'; exception when others then out := out || ' estoque_svc=ERRO ' || sqlstate; end;
  reset role;

  -- signup: gatilho handle_new_user continua criando o perfil
  insert into auth.users (id, instance_id, aud, role, email) values (novo, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-signup@example.invalid');
  select count(*) into n from profiles where id=novo; out := out || ' | signup profile=' || n;
  raise exception 'RESULTADO %', out;
end $t$;
