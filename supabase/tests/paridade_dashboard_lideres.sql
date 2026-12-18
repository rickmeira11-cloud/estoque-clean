-- Paridade Dashboard x pendencias_base: "Ministerios sem lider" e "2ou+ sem lider".
-- Tudo e desfeito (raise exception no fim). Planta casos de borda na BNU, dentro da transacao, e compara
-- a regra ANTIGA do Dashboard (replicada em SQL: ministerios/grupos ativos sem vinculo de lider; vinculo de ministerio
-- so se is_active) com o que pendencias_itens devolve para um admin da BNU.
-- ESPERADO: old_min = func_min e old_grp = func_grp (dos dados reais + plantados), e os nomes TESTE certos.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; adm uuid; m1 uuid; a uuid; b uuid; c uuid; d uuid; e uuid; f uuid; g uuid;
  old_min int; old_grp int; fn_min int; fn_grp int; nomes_min text; nomes_grp text;
begin
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu order by p.id limit 1;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par@example.invalid','TESTE par membro',true) returning id into m1;
  insert into ministries(church_id,name,is_active) values (bnu,'TESTE par minA sem lider',true) returning id into a;
  insert into ministries(church_id,name,is_active) values (bnu,'TESTE par minB com lider',true) returning id into b;
  insert into ministries(church_id,name,is_active) values (bnu,'TESTE par minC so lider inativo',true) returning id into c;
  insert into ministries(church_id,name,is_active) values (bnu,'TESTE par minD inativo',false) returning id into d;
  insert into ministry_members(ministry_id,church_id,name,member_id,role,is_active) values (b,bnu,'x',m1,'lider',true), (c,bnu,'x',m1,'lider',false);
  insert into small_groups(church_id,name,weekday,time,is_active) values (bnu,'TESTE par grpE sem lider','quarta','19:00',true) returning id into e;
  insert into small_groups(church_id,name,weekday,time,is_active) values (bnu,'TESTE par grpF com lider','quarta','19:00',true) returning id into f;
  insert into small_groups(church_id,name,weekday,time,is_active) values (bnu,'TESTE par grpG inativo','quarta','19:00',false) returning id into g;
  insert into small_group_members(small_group_id,member_id,role) values (f,m1,'leader');

  -- regra antiga do Dashboard
  select count(*) into old_min from ministries m where m.church_id=bnu and m.is_active
    and not exists (select 1 from ministry_members l where l.ministry_id=m.id and l.is_active and l.role='lider');
  select count(*) into old_grp from small_groups gg where gg.church_id=bnu and gg.is_active
    and not exists (select 1 from small_group_members l where l.small_group_id=gg.id and l.role='leader');

  -- funcao, como admin da BNU
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*), string_agg(titulo, ' | ' order by titulo) filter (where titulo like 'TESTE par%') into fn_min, nomes_min from public.pendencias_itens(bnu,'min_sem_lider');
  select count(*), string_agg(titulo, ' | ' order by titulo) filter (where titulo like 'TESTE par%') into fn_grp, nomes_grp from public.pendencias_itens(bnu,'grupo_sem_lider');
  reset role;
  raise exception E'RESULTADO old_min=% func_min=% old_grp=% func_grp=%\n plantados min: %\n plantados grp: %', old_min, fn_min, old_grp, fn_grp, nomes_min, nomes_grp;
end $t$;
-- ESPERADO (18/12/2026): old_min=6 func_min=6 old_grp=5 func_grp=5
--   plantados min: TESTE par minA sem lider | TESTE par minC so lider inativo
--   plantados grp: TESTE par grpE sem lider
