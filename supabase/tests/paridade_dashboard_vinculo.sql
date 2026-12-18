-- Paridade Dashboard x pendencias_base: "Membros sem ministerio e sem 2ou+".
-- Tudo e desfeito (raise exception no fim). Planta casos de borda na BNU e compara a regra ANTIGA do Dashboard
-- (replicada em SQL: membros ativos que nao estao em vinculo ativo de ministerio ativo DESTA igreja nem em grupo ativo
-- DESTA igreja) com pendencias_itens para um admin da BNU.
-- Casos: m1 so em ministerio inativo (conta), m2 em ministerio ativo (nao), m3 em grupo ativo (nao),
--        m4 so em grupo inativo (conta), m5 so em ministerio de OUTRA igreja (conta), m6 membro inativo (nao),
--        m7 com vinculo de ministerio inativo (is_active=false) em ministerio ativo (conta).
-- ESPERADO: old = func (reais + plantados) e plantados = m1, m4, m5, m7 (TESTE par ... ).
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid; adm uuid; ma uuid; mi uuid; mo uuid; ga uuid; gi uuid;
  m1 uuid; m2 uuid; m3 uuid; m4 uuid; m5 uuid; m6 uuid; m7 uuid; old_n int; fn_n int; nomes text;
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu order by p.id limit 1;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par1@example.invalid','TESTE par m1 so min inativo',true) returning id into m1;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par2@example.invalid','TESTE par m2 em min ativo',true) returning id into m2;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par3@example.invalid','TESTE par m3 em grupo ativo',true) returning id into m3;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par4@example.invalid','TESTE par m4 so grupo inativo',true) returning id into m4;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par5@example.invalid','TESTE par m5 so min de outra igreja',true) returning id into m5;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par6@example.invalid','TESTE par m6 inativo',false) returning id into m6;
  insert into members(church_id,email,full_name,is_active) values (bnu,'teste-par7@example.invalid','TESTE par m7 vinculo desativado',true) returning id into m7;
  insert into ministries(church_id,name,is_active) values (bnu,'TESTE par minAtivo',true) returning id into ma;
  insert into ministries(church_id,name,is_active) values (bnu,'TESTE par minInativo',false) returning id into mi;
  insert into ministries(church_id,name,is_active) values (tbo,'TESTE par minOutraIgreja',true) returning id into mo;
  insert into small_groups(church_id,name,weekday,time,is_active) values (bnu,'TESTE par grpAtivo','quarta','19:00',true) returning id into ga;
  insert into small_groups(church_id,name,weekday,time,is_active) values (bnu,'TESTE par grpInativo','quarta','19:00',false) returning id into gi;
  insert into ministry_members(ministry_id,church_id,name,member_id,role,is_active) values
    (mi,bnu,'x',m1,'membro',true), (ma,bnu,'x',m2,'membro',true), (mo,tbo,'x',m5,'membro',true), (ma,bnu,'x',m7,'membro',false);
  insert into small_group_members(small_group_id,member_id,role) values (ga,m3,'member'), (gi,m4,'member');

  -- regra antiga do Dashboard
  select count(*) into old_n from members me where me.church_id=bnu and me.is_active
    and not exists (select 1 from ministry_members l join ministries x on x.id=l.ministry_id where l.member_id=me.id and l.is_active and x.is_active and x.church_id=bnu)
    and not exists (select 1 from small_group_members l join small_groups x on x.id=l.small_group_id where l.member_id=me.id and x.is_active and x.church_id=bnu);

  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*), string_agg(titulo, ' | ' order by titulo) filter (where titulo like 'TESTE par%') into fn_n, nomes from public.pendencias_itens(bnu,'membro_sem_vinculo');
  reset role;
  raise exception E'RESULTADO old=% func=%\n plantados: %', old_n, fn_n, nomes;
end $t$;
-- ESPERADO (18/12/2026): old=6 func=6 (2 reais + 4 plantados)
--   plantados: TESTE par m1 so min inativo | TESTE par m4 so grupo inativo | TESTE par m5 so min de outra igreja | TESTE par m7 vinculo desativado
