-- Teste das politicas do bucket event-attachments (migration 11). Tudo desfeito (raise exception no fim).
-- Para testar ANTES de aplicar, cole a migration 11 antes do bloco, na mesma execucao.
-- Esperado: bucket_publico=false politicas_public=0
--   ANON insert=bloqueado select=0 delete=0 | OUTRA_IGREJA insert=bloqueado select=0 delete=0
--   VIEWER select=1 insert=bloqueado delete=0 | ADMIN insert=ok select=2 (semente+o do admin) igreja_errada=bloqueado evento_de_outra=bloqueado
--   evento_de_outra=bloqueado nao_uuid=bloqueado sem_pasta=bloqueado delete=1.  'ERRO' (ex.: de cast) ou 'PERMITIDO' = falha.
-- Sem dado real: objetos e linhas de teste existem so dentro da transacao.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid; adm uuid; vw uuid; outra uuid; ev uuid; ev_outro uuid; n int; out text := '';
  base text; pub boolean; npol int;
begin
  select id into tbo from churches where name='POIEMA TBO';
  select id into ev from events where church_id=bnu limit 1;
  ev_outro := gen_random_uuid(); -- nao ha evento de outra igreja: um id inexistente exercita o mesmo ramo (evento nao pertence a igreja)
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vw from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and p.id<>adm and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into outra from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=tbo and p.id not in (adm,vw) limit 1;
  update user_churches set is_active=false where user_id=outra and church_id=bnu;
  update profiles set role='viewer' where id=vw;
  perform set_config('storage.allow_delete_query','true',true); -- o storage bloqueia DELETE direto; a RLS continua valendo
  base := bnu::text || '/' || ev::text || '/';
  select public into pub from storage.buckets where id='event-attachments';
  select count(*) into npol from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'event_attachments%' and 'public' = any(roles::text[]);
  out := 'bucket_publico=' || pub || ' politicas_public=' || npol;
  insert into storage.objects (bucket_id, name) values ('event-attachments', base || 'semente.pdf');

  set local role anon;
  begin insert into storage.objects (bucket_id, name) values ('event-attachments', base || 'anon.pdf'); out := out || ' | ANON insert=PERMITIDO'; exception when others then out := out || ' | ANON insert=bloqueado'; end;
  select count(*) into n from storage.objects where bucket_id='event-attachments'; out := out || ' select=' || n;
  delete from storage.objects where bucket_id='event-attachments'; get diagnostics n = row_count; out := out || ' delete=' || n;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub',outra,'role','authenticated')::text, true);
  set local role authenticated;
  begin insert into storage.objects (bucket_id, name) values ('event-attachments', base || 'outra.pdf'); out := out || ' | OUTRA_IGREJA insert=PERMITIDO'; exception when others then out := out || ' | OUTRA_IGREJA insert=bloqueado'; end;
  select count(*) into n from storage.objects where bucket_id='event-attachments'; out := out || ' select=' || n;
  delete from storage.objects where bucket_id='event-attachments'; get diagnostics n = row_count; out := out || ' delete=' || n;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub',vw,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from storage.objects where bucket_id='event-attachments'; out := out || ' | VIEWER select=' || n;
  begin insert into storage.objects (bucket_id, name) values ('event-attachments', base || 'viewer.pdf'); out := out || ' insert=PERMITIDO'; exception when others then out := out || ' insert=bloqueado'; end;
  delete from storage.objects where bucket_id='event-attachments'; get diagnostics n = row_count; out := out || ' delete=' || n;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  begin insert into storage.objects (bucket_id, name) values ('event-attachments', base || 'admin.pdf'); out := out || ' | ADMIN insert=ok'; exception when others then out := out || ' | ADMIN insert=ERRO ' || sqlstate; end;
  select count(*) into n from storage.objects where bucket_id='event-attachments'; out := out || ' select=' || n;
  begin insert into storage.objects (bucket_id, name) values ('event-attachments', tbo::text || '/' || ev::text || '/x.pdf'); out := out || ' igreja_errada=PERMITIDO'; exception when insufficient_privilege then out := out || ' igreja_errada=bloqueado'; when others then out := out || ' igreja_errada=ERRO ' || sqlstate; end;
  if ev_outro is not null then
    begin insert into storage.objects (bucket_id, name) values ('event-attachments', bnu::text || '/' || ev_outro::text || '/x.pdf'); out := out || ' evento_de_outra=PERMITIDO'; exception when insufficient_privilege then out := out || ' evento_de_outra=bloqueado'; when others then out := out || ' evento_de_outra=ERRO ' || sqlstate; end;
  end if;
  begin insert into storage.objects (bucket_id, name) values ('event-attachments', 'nao-e-uuid/outro/x.pdf'); out := out || ' nao_uuid=PERMITIDO'; exception when insufficient_privilege then out := out || ' nao_uuid=bloqueado'; when others then out := out || ' nao_uuid=ERRO ' || sqlstate; end;
  begin insert into storage.objects (bucket_id, name) values ('event-attachments', 'x.pdf'); out := out || ' sem_pasta=PERMITIDO'; exception when insufficient_privilege then out := out || ' sem_pasta=bloqueado'; when others then out := out || ' sem_pasta=ERRO ' || sqlstate; end;
  delete from storage.objects where bucket_id='event-attachments' and name = base || 'admin.pdf'; get diagnostics n = row_count; out := out || ' delete=' || n;
  reset role;
  raise exception 'RESULTADO %', out;
end $t$;
