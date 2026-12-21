-- Teste da anonimizacao de membros (migration 20261217000027): funcao anonymize_member, lista de bloqueio e trigger.
-- Roda no banco real, mas TUDO e desfeito: termina com raise exception; o "erro" final e o resultado.
-- Dados plantados com e-mails example.invalid (o repositorio e publico). Para testar ANTES de aplicar, cole a
-- migration 27 antes deste bloco, na mesma execucao (o DDL tambem e desfeito).
-- Esperado (uma linha por persona, depois os casos do admin):
--   ANON            anonimizar=bloqueado preview=bloqueado bloqueados=bloqueado
--   VIEWER/OPERATOR/OUTRA_IGREJA/VINCULO_DESATIVADO/PERFIL_DESATIVADO  anonimizar=bloqueado preview=bloqueado bloqueados=0
--   SERVICE_ROLE    bloqueados=1 (le a lista; 1 = a linha plantada) anonimizar=bloqueado (sem execute)
--   ADMIN_BNU       (bloqueados_visiveis=1) outra_igreja=bloqueado nome_errado=nome_nao_confere perfil_ativo=perfil_ativo (preview ativos=1)
--                   escrita direta em members_bloqueados=bloqueado (insert/update/delete); update direto em audit_log=0 linhas
--                   anonimizar (nome com caixa/espacos diferentes)=ok; repetir=ja_anonimizado
--                   members limpo=true (id, church_id, created_at mantidos) vinculos_iguais=true copia_ministerio_limpa=true (profile_id nulo)
--                   audit: 4 linhas mantidas (acao e data iguais) sem_valores=true formato_novo_mantido=true controle_intacto=true
--                   members_synced_intacto=true member_anonymized=1 (so a chave fields, sem o nome) bloqueio_sha256=1 hash_vetor(' A@Example.invalid ')=2f761a0b...eb76
--                   trigger: e-mail bloqueado (minusculo e MAIUSCULO) no insert=bloqueado; update de e-mail=bloqueado; e-mail novo=PERMITIDO; mesmo e-mail em OUTRA igreja=PERMITIDO (bloqueio e por igreja)
--   SUPER           anonimizar membro da BNU=ok
-- Qualquer valor diferente e falha de isolamento.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid; mid uuid; sg uuid;
  adm uuid; vw uuid; op uuid; outra uuid; sup uuid; vd uuid; pd uuid; prof_same uuid;
  t1 uuid; t2 uuid; t3 uuid; t4 uuid; a3 uuid;
  em constant text := 'anon-teste@example.invalid';
  nm constant text := 'Fulano Teste Anon';
  out text := ''; r text; n int; n2 int; b boolean; j jsonb;
  created_before timestamptz; links_before int; sg_before int; audit_sig text; audit_n int;
  ids uuid[]; labels text[] := array['VIEWER','OPERATOR','OUTRA_IGREJA','VINCULO_DESATIVADO','PERFIL_DESATIVADO'];
begin
  select id into tbo from churches where name='POIEMA TBO';
  select id into mid from ministries where church_id=bnu limit 1;
  select id into sg from small_groups where church_id=bnu limit 1;
  select p.id into sup from profiles p where p.role='super_admin' and p.is_active limit 1;
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vw from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and p.id<>adm and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into op from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and p.id not in (adm,vw) and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and p.id not in (adm,vw,op) and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into pd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and p.id not in (adm,vw,op,vd) and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into outra from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=tbo and p.id not in (adm,vw,op,vd,pd) limit 1;
  select p.id into prof_same from profiles p where p.role<>'super_admin' and p.id not in (adm,vw,op,vd,pd,outra,sup) order by p.id limit 1;

  update user_churches set is_active=false where user_id=vd and church_id=bnu;
  update profiles set is_active=false where id=pd;
  update user_churches set is_active=false where user_id=outra and church_id=bnu;
  update profiles set role='viewer' where id=vw;
  update profiles set role='operator' where id=op;
  -- perfil ATIVO com o mesmo e-mail do membro (caso de recusa)
  update profiles set email=em, is_active=true where id=prof_same;

  -- dados plantados (todos example.invalid)
  insert into members(church_id,email,full_name,phone,city,birth_date,spouse_name,accepts_communication,is_active,sheet_snapshot,app_locked_fields,source_row_id,submitted_at)
    values (bnu,em,nm,'14 90000-0000','CidadeTeste','1990-01-01','ConjugeTeste',true,true,'{"city":"x"}'::jsonb,array['city'],'src-teste',now()) returning id,created_at into t1,created_before;
  insert into members(church_id,email,full_name,phone) values (bnu,'anon-teste2@example.invalid','Beltrano Controle','14 90000-0001') returning id into t2;
  insert into members(church_id,email,full_name) values (tbo,'anon-teste3@example.invalid','Cicrano Outra Igreja') returning id into t3;
  insert into members(church_id,email,full_name) values (bnu,'anon-teste4@example.invalid','Sicrano Super') returning id into t4;
  insert into ministry_members(ministry_id,church_id,name,phone,email,photo_url,bio,member_id,profile_id,role)
    values (mid,bnu,nm,'14 90000-0000',em,'http://x.invalid/f.png','BIO_TESTE',t1,prof_same,'membro');
  if sg is not null then insert into small_group_members(small_group_id,member_id,role) values (sg,t1,'member'); end if;
  insert into audit_log(church_id,action,entity,entity_id,description,new_data) values (bnu,'member_created','members',t1,'Cadastrou manualmente o membro '||nm, jsonb_build_object('full_name','TESTE_VALOR','email',em));
  insert into audit_log(church_id,action,entity,entity_id,description,old_data,new_data) values (bnu,'member_updated','members',t1,'Editou membro '||nm, '{"city":"TESTE_VALOR_OLD"}','{"city":"TESTE_VALOR_NEW"}');
  insert into audit_log(church_id,action,entity,entity_id,description,new_data) values (bnu,'member_updated','members',t1,'Editou membro '||nm, '{"fields":["city"]}') returning id into a3;
  insert into audit_log(church_id,action,entity,entity_id,description,old_data,new_data) values (bnu,'member_sync_conflict','members',t1,'Planilha substituiu edicao do app em '||nm||': city','{"city":"TESTE_VALOR"}','{"city":"TESTE_VALOR2"}');
  insert into audit_log(church_id,action,entity,entity_id,description,new_data) values (bnu,'member_updated','members',t2,'Editou membro Beltrano Controle','{"city":"TESTE_VALOR_CTRL"}');
  insert into audit_log(church_id,action,entity,description,new_data) values (bnu,'members_synced','members','Sincronizacao de membros','{"inserted":1}');
  insert into members_bloqueados(church_id,email_hash) values (bnu, encode(extensions.digest('seed-bloqueado@example.invalid','sha256'),'hex'));

  select count(*) into links_before from ministry_members where member_id=t1;
  select count(*) into sg_before from small_group_members where member_id=t1;
  select md5(string_agg(id::text||action||created_at::text, ',' order by id)), count(*) into audit_sig, audit_n from audit_log where entity_id=t1;

  -- anon
  set local role anon;
  begin perform public.anonymize_member(t1, nm); r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; end;
  out := out || 'ANON anonimizar=' || r;
  begin perform public.members_anonymize_preview(t1); r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; end;
  out := out || ' preview=' || r;
  begin perform count(*) from members_bloqueados; r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; end;
  out := out || ' bloqueados=' || r;
  reset role;

  -- viewer, operator, outra igreja, vinculo desativado, perfil desativado
  ids := array[vw, op, outra, vd, pd];
  for i in 1..5 loop
    perform set_config('request.jwt.claims', json_build_object('sub', ids[i], 'role','authenticated')::text, true);
    set local role authenticated;
    begin perform public.anonymize_member(t1, nm); r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'erro:' || sqlstate; end;
    out := out || ' | ' || labels[i] || ' anonimizar=' || r;
    begin perform public.members_anonymize_preview(t1); r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'erro:' || sqlstate; end;
    out := out || ' preview=' || r;
    select count(*) into n from members_bloqueados;
    out := out || ' bloqueados=' || n;
    reset role;
  end loop;

  -- service_role (o sync): le a lista, nao executa a funcao
  set local role service_role;
  select count(*) into n from members_bloqueados;
  begin perform public.anonymize_member(t1, nm); r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'erro:' || sqlstate; end;
  out := out || ' | SERVICE_ROLE bloqueados=' || n || ' anonimizar=' || r;
  reset role;

  -- admin da BNU
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  out := out || ' | ADMIN_BNU';
  begin perform public.anonymize_member(t3, 'Cicrano Outra Igreja'); r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'erro:' || sqlstate; end;
  out := out || ' outra_igreja=' || r;
  begin perform public.anonymize_member(t1, 'Nome Errado'); r := 'PERMITIDO'; exception when others then r := case when sqlerrm like '%nome digitado%' then 'nome_nao_confere' else 'erro:' || sqlerrm end; end;
  out := out || ' nome_errado=' || r;
  begin perform public.anonymize_member(t1, nm); r := 'PERMITIDO'; exception when others then r := case when sqlerrm like '%conta de acesso ativa%' then 'perfil_ativo' else 'erro:' || sqlerrm end; end;
  out := out || ' perfil_ativo=' || r;
  j := public.members_anonymize_preview(t1);
  out := out || ' preview(profiles_ativos=' || (j->>'profiles_ativos') || ' profiles_total=' || (j->>'profiles_total') || ' store_people=' || (j->>'store_people') || ')';
  begin insert into members_bloqueados(church_id,email_hash) values (bnu, repeat('a',64)); r := 'PERMITIDO'; exception when insufficient_privilege then r := 'bloqueado'; end;
  out := out || ' insert_bloqueados=' || r;
  begin update members_bloqueados set blocked_by = null; get diagnostics n = row_count; r := 'PERMITIDO(' || n || ')'; exception when insufficient_privilege then r := 'bloqueado'; end;
  out := out || ' update_bloqueados=' || r;
  begin delete from members_bloqueados; get diagnostics n = row_count; r := 'PERMITIDO(' || n || ')'; exception when insufficient_privilege then r := 'bloqueado'; end;
  out := out || ' delete_bloqueados=' || r;
  update audit_log set old_data = null where id = a3; get diagnostics n = row_count;
  out := out || ' update_audit_direto=' || n;
  select count(*) into n from members_bloqueados;
  out := out || ' bloqueados_visiveis=' || n;
  reset role;

  -- a conta com o mesmo e-mail e desativada (passo que a mensagem pede ao admin) e a anonimizacao segue
  update profiles set is_active=false where id=prof_same;
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  begin j := public.anonymize_member(t1, '  FULANO   teste anon '); r := 'ok'; exception when others then r := 'erro:' || sqlerrm; end;
  out := out || ' anonimizar=' || r;
  begin perform public.anonymize_member(t1, nm); r := 'PERMITIDO'; exception when others then r := case when sqlerrm like '%ja anonimizado%' then 'ja_anonimizado' else 'erro:' || sqlerrm end; end;
  out := out || ' repetir=' || r;
  reset role;

  -- conferencia (como dono): members
  select (full_name='Membro anonimizado' and email is null and source_row_id is null and submitted_at is null and birth_date is null and birth_state is null
          and spouse_name is null and children_info is null and address_street is null and address_complement is null and neighborhood is null and city is null
          and phone is null and small_group is null and wants_to_host_group is null and serves_in_ministry is null and wants_to_serve_other_ministry is null
          and accepts_communication=false and is_active=false and sheet_snapshot is null and app_locked_fields='{}' and anonymized_at is not null
          and church_id=bnu and created_at=created_before)
    into b from members where id=t1;
  out := out || ' | members_limpo=' || b;
  select (select count(*) from ministry_members where member_id=t1)=links_before and (select count(*) from small_group_members where member_id=t1)=sg_before into b;
  out := out || ' vinculos_iguais=' || b;
  select bool_and(name='Membro anonimizado' and phone is null and email is null and photo_url is null and bio is null and profile_id is null) into b from ministry_members where member_id=t1;
  out := out || ' copia_ministerio_limpa=' || b;
  -- audit
  select count(*) into n from audit_log where entity_id=t1 and action<>'member_anonymized';
  select md5(string_agg(id::text||action||created_at::text, ',' order by id)) = audit_sig and n = audit_n - 0 into b from audit_log where entity_id=t1 and action<>'member_anonymized';
  out := out || ' audit_linhas=' || n || ' acao_e_data_iguais=' || b;
  select count(*) = 0 into b from audit_log where entity_id=t1 and (coalesce(old_data::text,'')||coalesce(new_data::text,'')||coalesce(description,'')) ~* '(TESTE_VALOR|Fulano|CidadeTeste|example.invalid)';
  out := out || ' sem_valores=' || b;
  select new_data = '{"fields":["city"]}'::jsonb into b from audit_log where id=a3;
  out := out || ' formato_novo_mantido=' || b;
  select count(*) = 1 into b from audit_log where entity_id=t2 and new_data::text like '%TESTE_VALOR_CTRL%' and description like '%Beltrano%';
  out := out || ' controle_intacto=' || b;
  select count(*) = 1 into b from audit_log where action='members_synced' and new_data='{"inserted":1}'::jsonb and description='Sincronizacao de membros';
  out := out || ' members_synced_intacto=' || b;
  select count(*) into n from audit_log where entity_id=t1 and action='member_anonymized' and user_id=adm and (select array_agg(k order by k) from jsonb_object_keys(new_data) k)=array['fields'] and description not like '%Fulano%';
  out := out || ' member_anonymized=' || n;
  select count(*) into n from members_bloqueados where church_id=bnu and email_hash = encode(extensions.digest(em,'sha256'),'hex') and blocked_by=adm;
  out := out || ' bloqueio_sha256=' || n;
  out := out || ' hash_vetor(A@Example.invalid )=' || public.email_block_hash(' A@Example.invalid ');

  -- trigger de reserva (admin)
  perform set_config('request.jwt.claims', json_build_object('sub', adm, 'role','authenticated')::text, true);
  set local role authenticated;
  begin insert into members(church_id,email,full_name) values (bnu,em,'Reimport'); r := 'PERMITIDO'; exception when others then r := case when sqlerrm like 'E-mail bloqueado%' then 'bloqueado' else 'erro:' || sqlerrm end; end;
  out := out || ' | insert_bloqueado=' || r;
  begin insert into members(church_id,email,full_name) values (bnu,upper(em),'Reimport'); r := 'PERMITIDO'; exception when others then r := case when sqlerrm like 'E-mail bloqueado%' then 'bloqueado' else 'erro:' || sqlerrm end; end;
  out := out || ' insert_MAIUSCULO=' || r;
  begin update members set email=em where id=t2; r := 'PERMITIDO'; exception when others then r := case when sqlerrm like 'E-mail bloqueado%' then 'bloqueado' else 'erro:' || sqlerrm end; end;
  out := out || ' update_email=' || r;
  begin insert into members(church_id,email,full_name) values (bnu,'anon-novo@example.invalid','Novo'); r := 'PERMITIDO'; exception when others then r := 'erro:' || sqlerrm; end;
  out := out || ' email_novo=' || r;
  reset role;
  -- o mesmo e-mail em OUTRA igreja nao e bloqueado (bloqueio e por igreja)
  begin insert into members(church_id,email,full_name) values (tbo,em,'Outra igreja'); r := 'PERMITIDO'; exception when others then r := 'erro:' || sqlerrm; end;
  out := out || ' mesma_email_outra_igreja=' || r;

  -- super_admin
  perform set_config('request.jwt.claims', json_build_object('sub', sup, 'role','authenticated')::text, true);
  set local role authenticated;
  begin perform public.anonymize_member(t4, 'Sicrano Super'); r := 'ok'; exception when others then r := 'erro:' || sqlerrm; end;
  out := out || ' | SUPER anonimizar=' || r;
  reset role;

  raise exception 'RESULTADO %', out;
end $t$;
