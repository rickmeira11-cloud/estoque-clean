-- Teste das funcoes da central de pendencias (pendencias_resumo / pendencias_itens / pendencias_base).
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception, entao nada e gravado.
-- Como rodar: SQL Editor do Supabase (ou execute_sql). O "erro" final e o resultado, uma linha por persona.
-- Planta dados de teste (nomes "TESTE pend...", e-mails example.invalid) na igreja BNU, dentro da transacao,
-- e confere o que cada persona enxerga. Esperado (ver o bloco ESPERADO no fim do arquivo):
--   ADMIN_BNU    : resumo=17 linhas/5 grupos, todos os tipos plantados aparecem, consistencia 0
--   OPERATOR     : resumo=10 linhas/2 grupos (estoque e patrimonio); igreja, sistema e acessos = 0
--   VIEWER, OUTRA_IGREJA, VINCULO_DESATIVADO, PERFIL_DESATIVADO : resumo=0 e itens=0 em todos os tipos
--   ANON         : permissao negada (resumo e itens)
--   todos        : pendencias_base bloqueada; tipo invalido da erro 22023 (ANON: permissao negada)
-- Pre-requisitos: igreja BNU com 4 admins que tenham so ela como vinculo ativo, e 1 admin da POIEMA TBO.
-- Nao use e-mails reais aqui: o repositorio e publico.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid;
  adm uuid; vw uuid; op uuid; outra uuid; vd uuid; pd uuid;
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  et uuid; b1 uuid; b2 uuid; b3 uuid; b4 uuid; b5 uuid; b6 uuid; b7 uuid; b8 uuid; b9 uuid; loc uuid; novo uuid := gen_random_uuid();
  nomes text[] := array['ANON','VIEWER','OPERATOR','OUTRA_IGREJA','VINCULO_DESATIVADO','PERFIL_DESATIVADO','ADMIN_BNU'];
  uids uuid[];
  tipos text[] := array['estoque_zerado','estoque_baixo','validade','estoque_parado','pat_manutencao','pat_devolucao','pat_proposta','pat_sem_nf','pat_sem_valor','pat_sem_local','min_sem_lider','grupo_sem_lider','membro_sem_vinculo','culto_sem_presenca','presenca_hoje','integracao','cadastro_pendente'];
  abrev text[] := array['ez','eb','val','parado','pm','pdev','pprop','psn','psv','psl','msl','gsl','msv','csp','ph','integ','cad'];
  semacento int; i int; k int; t text; out text := ''; nr int; ng int; n int; fv int; fh int; fp int; fs int; ntot int; rq int; inc int;
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vw from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id<>adm order by p.id limit 1;
  select p.id into op from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw) order by p.id limit 1;
  select p.id into vd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op) order by p.id limit 1;
  select p.id into pd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op,vd) order by p.id limit 1;
  select p.id into outra from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=tbo and p.id not in (adm,vw,op,vd,pd) limit 1;
  update user_churches set is_active=false where user_id=outra and church_id=bnu;
  update profiles set church_id=tbo where id=outra;
  update profiles set role='viewer' where id=vw;
  update profiles set role='operator' where id=op;
  update user_churches set is_active=false where user_id=vd and church_id=bnu;
  update profiles set is_active=false where id=pd;
  uids := array[null, vw, op, outra, vd, pd, adm];

  -- Dados de teste (so existem nesta transacao)
  insert into products(church_id,name,quantity,min_stock,is_active) values (bnu,'TESTE pend zerado',0,5,true), (bnu,'TESTE pend baixo',2,5,true);
  insert into products(church_id,name,quantity,min_stock,is_active,expiration_date) values
    (bnu,'TESTE pend val vencido',10,1,true,hoje-1), (bnu,'TESTE pend val hoje',10,1,true,hoje),
    (bnu,'TESTE pend val 3d',10,1,true,hoje+3), (bnu,'TESTE pend val 20d',10,1,true,hoje+20);
  delete from stock_movements where church_id=bnu;  -- sem movimentacao => estoque parado
  insert into patrimonio(church_id,name,is_active) values (bnu,'TESTE pend bem m1',true) returning id into b1;
  insert into patrimonio(church_id,name,is_active) values (bnu,'TESTE pend bem m2',true) returning id into b2;
  insert into patrimonio(church_id,name,is_active) values (bnu,'TESTE pend bem m3',true) returning id into b3;
  insert into patrimonio(church_id,name,is_active,status) values (bnu,'TESTE pend bem emprestado',true,'emprestado') returning id into b4;
  insert into patrimonio(church_id,name,is_active) values (bnu,'TESTE pend bem regularizar',true) returning id into b5;
  -- b6 esta completo (sem pendencia); b7 so falta o local
  insert into patrimonio(church_id,name,is_active,nfe_key,acquisition_value,physical_location) values (bnu,'TESTE pend bem completo',true,'x',1,'Sala') returning id into b6;
  insert into patrimonio(church_id,name,is_active,nfe_key,acquisition_value) values (bnu,'TESTE pend bem sem local',true,'x',1) returning id into b7;
  -- b8 tem local cadastrado (location_id) e nao tem localizacao fisica: NAO e "sem local". b9 tem strings vazias: sem nota e sem local.
  insert into locations(church_id,name) values (bnu,'TESTE pend local') returning id into loc;
  insert into patrimonio(church_id,name,is_active,nfe_key,acquisition_value,location_id) values (bnu,'TESTE pend bem com local cadastrado',true,'x',1,loc) returning id into b8;
  insert into patrimonio(church_id,name,is_active,nfe_key,nfe_file_path,acquisition_value,physical_location) values (bnu,'TESTE pend bem vazios',true,'',' ',1,'') returning id into b9;
  insert into patrimonio_manutencoes(church_id,patrimonio_id,date,description,next_maintenance_date) values
    (bnu,b1,hoje-30,'TESTE pend',hoje-1), (bnu,b2,hoje-30,'TESTE pend',hoje), (bnu,b3,hoje-30,'TESTE pend',hoje+5);
  insert into patrimonio_movimentacoes(church_id,patrimonio_id,type,expected_return_date) values (bnu,b4,'emprestimo',hoje-2);
  insert into patrimonio_pending_changes(church_id,change_type,external_id,proposed_data,status) values (bnu,'criar','TESTE pend ext','{"name":"TESTE pend proposta"}'::jsonb,'pendente');
  insert into ministries(church_id,name,is_active) values (bnu,'TESTE pend ministerio',true);
  insert into small_groups(church_id,name,weekday,time,is_active) values (bnu,'TESTE pend grupo','quarta','19:00',true);
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-pend@example.invalid','TESTE pend membro',true);
  insert into event_types(church_id,name) values (bnu,'TESTE pend Culto') returning id into et;
  insert into event_type_fields(event_type_id,field_key,label,field_type,is_active) values (et,'pend_presenca','TESTE pend','number',true);
  insert into events(church_id,name,event_date,event_type_id,is_active) values (bnu,'TESTE pend culto passado',hoje-3,et,true), (bnu,'TESTE pend evento hoje',hoje,et,true);
  insert into cron_runs(job,trigger,status,started_at) values ('events-sync','manual','error',now());
  insert into auth.users (id, instance_id, aud, role, email) values (novo, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'teste-pend@example.invalid');

  for i in 1..array_length(nomes,1) loop
    out := out || E'\n' || nomes[i] || ':';
    begin
      if uids[i] is null then perform set_config('request.jwt.claims','{}',true); set local role anon;
      else perform set_config('request.jwt.claims', json_build_object('sub',uids[i],'role','authenticated')::text, true); set local role authenticated; end if;

      select count(*), count(distinct r.grupo) into nr, ng from public.pendencias_resumo(bnu) r;
      out := out || ' resumo=' || nr || '/' || ng;
      inc := 0;
      for k in 1..array_length(tipos,1) loop
        t := tipos[k];
        select count(*) filter (where x.titulo like 'TESTE pend%' or x.tipo='estoque_parado'
                                   or (x.tipo='integracao' and x.titulo='Calendário da igreja' and x.faixa='vencido')
                                   or (x.tipo='cadastro_pendente' and x.faixa='hoje')),
               count(*) filter (where x.titulo like 'TESTE pend%' and x.faixa='vencido'),
               count(*) filter (where x.titulo like 'TESTE pend%' and x.faixa='hoje'),
               count(*) filter (where x.titulo like 'TESTE pend%' and x.faixa='prox7'),
               count(*) filter (where x.titulo like 'TESTE pend%' and x.faixa='sem_prazo'),
               count(*)
          into n, fv, fh, fp, fs, ntot from public.pendencias_itens(bnu, t) x;
        out := out || ' ' || abrev[k] || '=' || n;
        if t in ('validade','pat_manutencao') then out := out || '(v' || fv || '/h' || fh || '/p' || fp || '/s' || fs || ')'; end if;
        select r.qtd into rq from public.pendencias_resumo(bnu) r where r.tipo = t;
        if ntot < 200 and coalesce(rq, 0) <> ntot then inc := inc + 1; end if;
      end loop;
      out := out || ' inconsistencia=' || inc;
    exception when insufficient_privilege then out := out || ' resumo/itens=permissao_negada';
              when others then out := out || ' ERRO ' || sqlstate || ' ' || sqlerrm;
    end;
    -- O erro do bloco acima desfaz o "set local role"; reaplica o papel da persona antes das checagens abaixo
    reset role;
    if uids[i] is null then perform set_config('request.jwt.claims','{}',true); set local role anon;
    else perform set_config('request.jwt.claims', json_build_object('sub',uids[i],'role','authenticated')::text, true); set local role authenticated; end if;
    begin perform * from public.pendencias_base(bnu); out := out || ' base=PERMITIDO';
    exception when insufficient_privilege then out := out || ' base=bloq'; when others then out := out || ' base=ERRO ' || sqlstate; end;
    begin perform * from public.pendencias_itens(bnu, 'x''; drop table products; --'); out := out || ' tipo_invalido=PERMITIDO';
    exception when invalid_parameter_value then out := out || ' tipo_invalido=erro22023'; when insufficient_privilege then out := out || ' tipo_invalido=permissao_negada'; when others then out := out || ' tipo_invalido=ERRO ' || sqlstate; end;
    reset role;
  end loop;

  -- Admin da BNU consultando outra igreja (TBO): vazio
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into nr from public.pendencias_resumo(tbo);
  select count(*) into n from public.pendencias_itens(tbo, 'estoque_zerado');
  out := out || E'\nADMIN_BNU consultando TBO: resumo=' || nr || ' itens=' || n;
  select count(*) into nr from public.pendencias_resumo(null);
  out := out || ' | p_church nulo: resumo=' || nr;
  -- Acentos: nenhum texto devolvido pode ter as formas sem acento
  select count(*) into semacento from (
    select titulo, detalhe from public.pendencias_itens(bnu,'estoque_parado')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'integracao')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'cadastro_pendente')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'culto_sem_presenca')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'presenca_hoje')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'pat_manutencao')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'pat_devolucao')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'min_sem_lider')
    union all select titulo, detalhe from public.pendencias_itens(bnu,'estoque_baixo')
  ) z where coalesce(z.titulo,'') || ' ' || coalesce(z.detalhe,'') ~* '(movimentacao|ultima|\mha\M|manutencao|devolucao|presenca|aprovacao|sincronizacao|calendario|minimo|lider|\mnao\M)';
  out := out || ' | textos_sem_acento=' || semacento;
  reset role;

  -- Grants: so authenticated executa resumo e itens; base ninguem
  select count(*) into n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname in ('pendencias_resumo','pendencias_itens') and has_function_privilege('authenticated', p.oid, 'execute');
  out := out || E'\nexec_authenticated(resumo,itens)=' || n;
  select count(*) into n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'pendencias_%' and has_function_privilege('anon', p.oid, 'execute');
  out := out || ' exec_anon=' || n;
  select count(*) into n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname='pendencias_base' and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('service_role', p.oid, 'execute'));
  out := out || ' exec_base_authenticated_ou_service=' || n;
  select count(*) into n from pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'pendencias_%' and p.prosecdef and p.provolatile='s' and p.proconfig::text like '%search_path=public%';
  out := out || ' definer_stable_searchpath=' || n || '/3';
  raise exception E'RESULTADO %', out;
end $t$;

-- ESPERADO (execucao de 18/12/2026, depois da Migration pendencias_sem_local; "inconsistencia" compara resumo x itens):
-- ANON: resumo/itens=permissao_negada base=bloq tipo_invalido=permissao_negada
-- VIEWER, OUTRA_IGREJA, VINCULO_DESATIVADO, PERFIL_DESATIVADO: resumo=0/0, todos os tipos=0, inconsistencia=0 base=bloq tipo_invalido=erro22023
-- OPERATOR: resumo=10/2 ez=1 eb=1 val=4(v1/h1/p1/s1) parado=1 pm=3(v1/h1/p1/s0) pdev=1 pprop=1 psn=6 psv=5 psl=7 msl=0 gsl=0 msv=0 csp=0 ph=0 integ=0 cad=0 inconsistencia=0 base=bloq tipo_invalido=erro22023
-- ADMIN_BNU: resumo=17/5 ez=1 eb=1 val=4(v1/h1/p1/s1) parado=1 pm=3(v1/h1/p1/s0) pdev=1 pprop=1 psn=6 psv=5 psl=7 msl=1 gsl=1 msv=1 csp=1 ph=1 integ=1 cad=1 inconsistencia=0 base=bloq tipo_invalido=erro22023
--   (psn=6: 5 bens sem nada + b9 com strings vazias; psv=5; psl=7: 5 sem nada + b7 + b9. O bem completo (b6) e o bem com location_id (b8) nao aparecem em nenhum)
-- ADMIN_BNU consultando TBO: resumo=0 itens=0 | p_church nulo: resumo=0 | textos_sem_acento=0
-- exec_authenticated(resumo,itens)=2 exec_anon=0 exec_base_authenticated_ou_service=0 definer_stable_searchpath=3/3
