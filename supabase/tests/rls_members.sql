-- Teste de RLS de members e ministry_members (leitura só para admin da igreja).
-- Roda no banco real, mas TUDO é desfeito: termina com raise exception; o "erro" final é o resultado.
-- Como rodar: SQL Editor do Supabase (ou execute_sql). Para testar uma migration ANTES de aplicar,
-- cole o conteúdo das migrations 04 e 05 antes deste bloco, na mesma execução (o DDL também é desfeito).
-- Esperado (BNU com N membros ativos e M vínculos de ministério):
--   ANON members=bloqueado ministry_members=bloqueado
--   VIEWER/OPERATOR select=0 update=0 insert=bloqueado (nos dois)
--   ADMIN_BNU members=N update=1 insert=PERMITIDO (church_id e submitted_at corretos; e-mail repetido=bloqueado_unico)
--   ADMIN_OUTRA members_bnu=0 ministry_bnu=0 insert_bnu=bloqueado | SUPER members=N+1 (igrejas que opera; +1 é a linha inserida pelo admin no próprio teste)
--   ANON insert=bloqueado
-- Qualquer valor diferente é falha de isolamento. Sem e-mails reais: o repositório é público.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid; adm uuid; vw uuid; op uuid; outra uuid; sup uuid;
  nm int; nmm int; n int; out text := ''; mid uuid; mem uuid;
begin
  select id into tbo from churches where name='POIEMA TBO';
  select count(*) into nm from members where church_id=bnu;
  select count(*) into nmm from ministry_members mm join ministries m on m.id=mm.ministry_id where m.church_id=bnu;
  select id into mid from ministries where church_id=bnu limit 1;
  select id into mem from members where church_id=bnu limit 1;
  select p.id into sup from profiles p where p.role='super_admin' and p.is_active limit 1;
  -- admins só da BNU, distintos
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vw from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and p.id<>adm and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into op from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and p.id not in (adm,vw) and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  -- admin "de outra igreja": admin com vínculo na TBO, sem vínculo ativo na BNU (simulado, desfeito no final)
  select p.id into outra from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=tbo and p.id not in (adm,vw,op) limit 1;
  update user_churches set is_active=false where user_id=outra and church_id=bnu;
  -- viewer e operator simulados
  update profiles set role='viewer' where id=vw;
  update profiles set role='operator' where id=op;

  -- anon
  set local role anon;
  begin perform count(*) from members; out := out || 'ANON members=PERMITIDO'; exception when insufficient_privilege then out := out || 'ANON members=bloqueado'; end;
  begin perform count(*) from ministry_members; out := out || ' ministry_members=PERMITIDO'; exception when insufficient_privilege then out := out || ' ministry_members=bloqueado'; end;
  begin insert into members(church_id, email, full_name) values (bnu,'teste-rls3@example.invalid','Teste RLS'); out := out || ' insert=PERMITIDO'; exception when insufficient_privilege then out := out || ' insert=bloqueado'; end;
  reset role;

  -- viewer, operator
  for i in 1..2 loop
    perform set_config('request.jwt.claims', json_build_object('sub', case i when 1 then vw else op end,'role','authenticated')::text, true);
    set local role authenticated;
    out := out || ' | ' || case i when 1 then 'VIEWER' else 'OPERATOR' end;
    select count(*) into n from members; out := out || ' members_select=' || n;
    update members set full_name = full_name where church_id=bnu; get diagnostics n = row_count; out := out || ' update=' || n;
    begin insert into members(church_id, full_name, email, is_active) values (bnu,'Teste RLS','teste-rls@example.invalid',true); out := out || ' insert=PERMITIDO';
      exception when insufficient_privilege then out := out || ' insert=bloqueado'; end;
    select count(*) into n from ministry_members; out := out || ' | ministry_select=' || n;
    update ministry_members set name = name where church_id=bnu; get diagnostics n = row_count; out := out || ' update=' || n;
    begin insert into ministry_members(ministry_id, church_id, name, member_id) values (mid,bnu,'Teste RLS',mem); out := out || ' insert=PERMITIDO';
      exception when insufficient_privilege then out := out || ' insert=bloqueado'; end;
    reset role;
  end loop;

  -- admin da BNU
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from members; out := out || ' | ADMIN_BNU members=' || n || '/' || nm;
  update members set full_name = full_name where id=mem; get diagnostics n = row_count; out := out || ' update=' || n;
  begin insert into members(church_id, source_row_id, submitted_at, email, full_name, accepts_communication, is_active) values (bnu,null,now(),'teste-rls@example.invalid','Teste RLS',false,true) returning id into mem; out := out || ' insert=PERMITIDO';
    select count(*) into n from members where id=mem and church_id=bnu and submitted_at is not null and source_row_id is null and sheet_snapshot is null; out := out || ' campos_ok=' || n;
    exception when insufficient_privilege then out := out || ' insert=bloqueado'; end;
  begin insert into members(church_id, email, full_name) values (bnu,'teste-rls@example.invalid','Duplicado'); out := out || ' repetido=PERMITIDO';
    exception when unique_violation then out := out || ' repetido=bloqueado_unico'; when insufficient_privilege then out := out || ' repetido=sem_permissao'; end;
  select count(*) into n from ministry_members; out := out || ' ministry=' || n || '/' || nmm;
  update ministry_members set name = name where id=(select id from ministry_members limit 1); get diagnostics n = row_count; out := out || ' update_min=' || n;
  reset role;

  -- admin de outra igreja
  perform set_config('request.jwt.claims', json_build_object('sub',outra,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from members where church_id=bnu; out := out || ' | ADMIN_OUTRA members_bnu=' || n;
  select count(*) into n from ministry_members where church_id=bnu; out := out || ' ministry_bnu=' || n;
  begin insert into members(church_id, email, full_name) values (bnu,'teste-rls2@example.invalid','Teste RLS'); out := out || ' insert_bnu=PERMITIDO';
    exception when insufficient_privilege then out := out || ' insert_bnu=bloqueado'; end;
  reset role;

  -- super_admin (vínculos ativos nas igrejas que opera)
  perform set_config('request.jwt.claims', json_build_object('sub',sup,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from members; out := out || ' | SUPER members=' || n;
  select count(*) into n from ministry_members; out := out || ' ministry=' || n;
  reset role;

  raise exception 'RESULTADO % (N=% M=%)', out, nm, nmm;
end $t$;
