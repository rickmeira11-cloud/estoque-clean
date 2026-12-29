-- Teste da migration 20261229000002_rls_initplan (8 policies com (select auth.uid()/auth.role())).
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception; o "erro" final e o resultado. Nada e gravado, so lido.
-- Fluxo, numa unica execucao: [1] bloco "antes"  ->  [2] cole aqui o texto da migration  ->  [3] bloco "depois".
-- O que prova: para cada usuario ativo (e anon), quantas linhas de profiles, user_churches, ministry_members, members,
-- push_subscriptions e cron_runs ele enxerga sao IGUAIS antes e depois; e nenhuma das 8 policies tem auth.uid()/auth.role() "solto".
-- Saida sem dados reais: so contagens e PASS/FAIL.
-- Resultado esperado: tudo PASS.

-- [1] antes
create temp table snap(fase text, uid uuid, tbl text, n bigint);
grant all on snap to public;
create function pg_temp.tira_foto(p_fase text) returns void language plpgsql as $f$
declare u uuid; t text; n bigint;
begin
  foreach t in array array['profiles','user_churches','ministry_members','members','push_subscriptions','cron_runs'] loop
    for u in select id from public.profiles where is_active loop
      execute 'set local role authenticated';
      perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
      begin execute format('select count(*) from public.%I', t) into n; exception when others then n := -1; end;
      execute 'reset role';
      insert into snap values (p_fase, u, t, n);
    end loop;
    -- anon (sem sessao)
    execute 'set local role anon';
    perform set_config('request.jwt.claims', '{}', true);
    begin execute format('select count(*) from public.%I', t) into n; exception when others then n := -1; end;
    execute 'reset role';
    insert into snap values (p_fase, null, t, n);
  end loop;
end $f$;
select pg_temp.tira_foto('antes');

-- [2] >>> cole aqui o conteudo de supabase/migrations/20261229000002_rls_initplan.sql <<<

-- [3] depois
select pg_temp.tira_foto('depois');
do $t$
declare out text := ''; diff int; total int; naozero int; sobra int;
begin
  select count(*) into total from snap where fase = 'antes';
  select count(*) into diff from snap a join snap d on d.fase = 'depois' and d.tbl = a.tbl and d.uid is not distinct from a.uid
    where a.fase = 'antes' and d.n <> a.n;
  select count(*) into naozero from snap where fase = 'antes' and n > 0;
  out := out || ' contagens_iguais=' || case when diff = 0 then 'PASS' else 'FAIL(' || diff || ' diferencas)' end;
  out := out || ' amostra_nao_vazia=' || case when total > 20 and naozero > 5 then 'PASS' else 'FAIL(total=' || total || ' naozero=' || naozero || ')' end;

  select count(*) into sobra from pg_policies
   where schemaname = 'public'
     and (tablename, policyname) in (('profiles','profiles_insert'),('profiles','profiles_select'),('profiles','profiles_update'),('ministry_members','ministry_members_write'),('user_churches','uc_select'),('push_subscriptions','push_own'),('members','members: escrita apenas service_role'),('cron_runs','cron_runs_select'))
     and (regexp_replace(coalesce(qual,'') || ' ' || coalesce(with_check,''), '\( SELECT auth\.(uid|role)\(\) AS (uid|role)\)', '', 'g') ~ 'auth\.(uid|role)\(\)');
  out := out || ' sem_auth_solto=' || case when sobra = 0 then 'PASS' else 'FAIL(' || sobra || ' policies)' end;

  select count(*) into sobra from pg_policies
   where schemaname = 'public' and roles::text = '{authenticated}' and permissive = 'PERMISSIVE'
     and (tablename, policyname, cmd) in (('profiles','profiles_insert','INSERT'),('profiles','profiles_select','SELECT'),('profiles','profiles_update','UPDATE'),('ministry_members','ministry_members_write','ALL'),('user_churches','uc_select','SELECT'),('push_subscriptions','push_own','ALL'),('members','members: escrita apenas service_role','ALL'),('cron_runs','cron_runs_select','SELECT'));
  out := out || ' roles_cmd_inalterados=' || case when sobra = 8 then 'PASS' else 'FAIL(' || sobra || '/8)' end;
  raise exception 'RESULTADO:%', out;
end $t$;
