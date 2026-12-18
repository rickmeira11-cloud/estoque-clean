-- Paridade Dashboard x pendencias_base: "Cultos sem presenca (ultimos 30 dias)".
-- Tudo e desfeito (raise exception no fim). Compara a regra ANTIGA do Dashboard (replicada em SQL: so o PRIMEIRO tipo de
-- evento com "culto" no nome; eventos ativos dos ultimos 30 dias ate ontem; algum campo numerico ativo, exceto
-- pessoas_servindo, sem valor) com pendencias_itens (todos os tipos com "culto" no nome) para um admin da BNU.
-- Casos plantados: e1 no tipo "Culto" real, 5 dias atras, sem preencher (conta nos dois); e2 no tipo real, preenchido (nenhum);
--   e3 em um SEGUNDO tipo "TESTE par Culto Jovens" (tem "culto" no nome), 3 dias atras, sem preencher (DIVERGENCIA: so a funcao conta);
--   e4 tipo real 31 dias atras (fora da janela); e5 tipo real hoje (nao e passado); e6 tipo real inativo.
-- ESPERADO: old = 1, func = 2. A diferenca e exatamente e3 (outro tipo com "culto" no nome).
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; adm uuid; hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  tipo1 uuid; tipo2 uuid; e2 uuid; rf record; old_n int; fn_n int; nomes text;
begin
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu order by p.id limit 1;
  select id into tipo1 from event_types where church_id=bnu and lower(name) like '%culto%' order by created_at limit 1;
  insert into event_types(church_id,name) values (bnu,'TESTE par Culto Jovens') returning id into tipo2;
  insert into event_type_fields(event_type_id,field_key,label,field_type,is_active) values (tipo2,'par_presenca','TESTE par','number',true);
  insert into events(church_id,name,event_date,event_type_id,is_active) values (bnu,'TESTE par e1 sem preencher',hoje-5,tipo1,true);
  insert into events(church_id,name,event_date,event_type_id,is_active) values (bnu,'TESTE par e2 preenchido',hoje-6,tipo1,true) returning id into e2;
  for rf in select id from event_type_fields where event_type_id=tipo1 and field_type='number' and is_active and field_key<>'pessoas_servindo' loop
    insert into event_field_values(event_id,field_id,value_number) values (e2,rf.id,10);
  end loop;
  insert into events(church_id,name,event_date,event_type_id,is_active) values (bnu,'TESTE par e3 outro tipo culto',hoje-3,tipo2,true);
  insert into events(church_id,name,event_date,event_type_id,is_active) values (bnu,'TESTE par e4 fora da janela',hoje-31,tipo1,true);
  insert into events(church_id,name,event_date,event_type_id,is_active) values (bnu,'TESTE par e5 hoje',hoje,tipo1,true);
  insert into events(church_id,name,event_date,event_type_id,is_active) values (bnu,'TESTE par e6 inativo',hoje-4,tipo1,false);

  -- regra antiga do Dashboard (so o primeiro tipo com "culto")
  select count(*) into old_n from events e where e.church_id=bnu and e.is_active and e.event_type_id=tipo1
    and e.event_date >= hoje-30 and e.event_date < hoje
    and exists (select 1 from event_type_fields f where f.event_type_id=tipo1 and f.field_type='number' and f.is_active and f.field_key<>'pessoas_servindo'
                and not exists (select 1 from event_field_values v where v.event_id=e.id and v.field_id=f.id and v.value_number is not null));

  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*), string_agg(titulo, ' | ' order by titulo) filter (where titulo like 'TESTE par%') into fn_n, nomes from public.pendencias_itens(bnu,'culto_sem_presenca');
  reset role;
  raise exception E'RESULTADO old=% func=%\n plantados na funcao: %', old_n, fn_n, nomes;
end $t$;
-- ESPERADO (18/12/2026): old=1 func=2
--   plantados na funcao: TESTE par e1 sem preencher | TESTE par e3 outro tipo culto
