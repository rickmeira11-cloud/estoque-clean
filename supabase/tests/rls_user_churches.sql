-- Teste de RLS de user_churches / profiles (isolamento por igreja).
-- Roda no banco real, mas TUDO é desfeito: termina com raise exception, então nada é gravado.
-- Como rodar: SQL Editor do Supabase (ou execute_sql). O "erro" final é o resultado:
--   RESULTADO ADMIN ve_outras=0 autovinculo=bloqueado vincular_outro=bloqueado mover=bloqueado altera_outras=0 apaga_outras=0 remove_propria=0 cria_propria=ok
--             | DUAS_IGREJAS proprios=2 regrava_os_dois=ok terceiro=bloqueado | SUPER vincular_outra=PERMITIDO | PERFIL autopromocao=bloqueado
-- Qualquer 'PERMITIDO' fora do SUPER, ou contagem diferente de 0, é falha de isolamento.
-- Pré-requisitos: igreja BNU, ao menos 1 admin só da BNU, 1 usuário com exatamente 2 igrejas, 1 super_admin.
-- Não use e-mails reais aqui: o repositório é público.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; adm uuid; duas uuid; sup uuid; alvo uuid; tbo uuid; third uuid; n int; out text := '';
begin
  select uc.user_id into adm from user_churches uc join profiles p on p.id=uc.user_id
   where p.role='admin' and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=uc.user_id)=1 limit 1;
  select user_id into duas from user_churches where is_active group by user_id having count(*)=2 limit 1;
  select id into sup from profiles where role='super_admin' limit 1;
  select id into tbo from churches where name='POIEMA TBO';
  select id into third from churches where id not in (bnu, tbo) limit 1;
  select uc.user_id into alvo from user_churches uc join profiles p on p.id=uc.user_id where uc.church_id=bnu and p.role<>'super_admin' and uc.user_id not in (adm,duas) limit 1;

  -- admin comum (só BNU)
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from user_churches where church_id<>bnu; out := out || 'ADMIN ve_outras=' || n;
  begin insert into user_churches(user_id,church_id,role,is_active) values (adm,third,'admin',true); out := out || ' autovinculo=PERMITIDO'; exception when insufficient_privilege then out := out || ' autovinculo=bloqueado'; end;
  begin insert into user_churches(user_id,church_id,role,is_active) values (alvo,third,'operator',true); out := out || ' vincular_outro=PERMITIDO'; exception when insufficient_privilege then out := out || ' vincular_outro=bloqueado'; end;
  begin update user_churches set church_id=third where user_id=adm; get diagnostics n = row_count; out := out || ' mover=' || n; exception when insufficient_privilege then out := out || ' mover=bloqueado'; end;
  update user_churches set role='admin' where church_id<>bnu; get diagnostics n = row_count; out := out || ' altera_outras=' || n;
  delete from user_churches where church_id<>bnu; get diagnostics n = row_count; out := out || ' apaga_outras=' || n;
  delete from user_churches where user_id=alvo and church_id=bnu; get diagnostics n = row_count; out := out || ' remove_propria=' || n;
  insert into user_churches(user_id,church_id,role,is_active) values (alvo,bnu,'operator',true); out := out || ' cria_propria=ok';
  reset role;

  -- usuário com duas igrejas
  perform set_config('request.jwt.claims', json_build_object('sub',duas,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from user_churches where user_id=duas; out := out || ' | DUAS_IGREJAS proprios=' || n;
  insert into user_churches(user_id,church_id,role,is_active) values (duas,tbo,'operator',true) on conflict (user_id,church_id) do update set is_active=true;
  insert into user_churches(user_id,church_id,role,is_active) values (duas,bnu,'operator',true) on conflict (user_id,church_id) do update set is_active=true;
  out := out || ' regrava_os_dois=ok';
  begin insert into user_churches(user_id,church_id,role,is_active) values (duas,third,'admin',true); out := out || ' terceiro=PERMITIDO'; exception when insufficient_privilege then out := out || ' terceiro=bloqueado'; end;
  reset role;

  -- super_admin
  perform set_config('request.jwt.claims', json_build_object('sub',sup,'role','authenticated')::text, true);
  set local role authenticated;
  begin insert into user_churches(user_id,church_id,role,is_active) values (alvo,third,'operator',true); out := out || ' | SUPER vincular_outra=PERMITIDO'; exception when insufficient_privilege then out := out || ' | SUPER vincular_outra=bloqueado'; end;
  reset role;

  -- verificação à parte: o próprio usuário consegue mudar o seu perfil para super_admin?
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  begin update profiles set role='super_admin' where id=adm; get diagnostics n = row_count; out := out || ' | PERFIL autopromocao_linhas=' || n; exception when insufficient_privilege then out := out || ' | PERFIL autopromocao=bloqueado'; end;
  reset role;
  raise exception 'RESULTADO %', out;
end $t$;
