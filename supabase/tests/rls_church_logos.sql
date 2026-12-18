-- Teste das politicas do bucket church-logos (migration 20261217000025). Tudo desfeito (raise exception no fim).
-- Para testar ANTES de aplicar, cole a migration 25 antes do bloco, na mesma execucao.
-- Persona x pasta (bnu = igreja do admin, tbo = outra igreja, nova = igreja que ainda nao existe, sem vinculo para ninguem):
--   ins = INSERT de arquivo novo; upd = UPDATE do arquivo semente (linhas afetadas); ups = upsert (INSERT ... ON CONFLICT DO UPDATE)
--   sobre o arquivo semente; del = DELETE do arquivo semente (linhas afetadas). ok/bloqueado; 'ERRO <sqlstate>' = falha do teste.
-- ESPERADO (apos a migration):
--   politicas: logos_auth_upload=0, church_logos_obj_*=3, logos_public_read=1
--   ANON, VIEWER, OPERATOR, VINCULO_DESATIVADO, PERFIL_DESATIVADO: tudo bloqueado/0 em bnu, tbo e nova
--   OUTRA_IGREJA (admin da TBO): bnu bloqueado/0; tbo ins=ok upd=1 ups=ok del=1; nova bloqueado/0
--   ADMIN_BNU: bnu ins=ok upd=1 ups=ok del=1; tbo e nova bloqueado/0; mover_para_tbo=bloqueado; nao_uuid, sem_pasta, uuid_maiusculo = bloqueado; subpasta=ok
--   SUPER_SEM_VINCULO (super_admin sem vinculo com nenhuma das pastas): ok/1 em bnu, tbo e nova; mover_para_tbo=ok; nao_uuid, sem_pasta, uuid_maiusculo = bloqueado; subpasta=ok
--   SUPER_PERFIL_DESATIVADO: tudo bloqueado/0
-- ANTES da migration: ins=ok para qualquer autenticado (logos_auth_upload) e upd=0/del=0/ups=bloqueado para todos.
-- Sem dado real: objetos e vinculos de teste existem so dentro da transacao; o logo real (<bnu>/logo.webp) nao e tocado.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid; nova uuid := gen_random_uuid();
  adm uuid; vw uuid; op uuid; outra uuid; vd uuid; pd uuid; sup uuid;
  nomes text[] := array['ANON','VIEWER','OPERATOR','OUTRA_IGREJA','VINCULO_DESATIVADO','PERFIL_DESATIVADO','ADMIN_BNU','SUPER_SEM_VINCULO','SUPER_PERFIL_DESATIVADO'];
  uids uuid[]; pastas text[]; rot text[] := array['bnu','tbo','nova'];
  i int; j int; n int; out text := ''; linha text; r text; p text;
  mal text[]; mrot text[] := array['nao_uuid','sem_pasta','uuid_maiusculo','subpasta'];
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vw from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id<>adm order by p.id limit 1;
  select p.id into op from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw) order by p.id limit 1;
  select p.id into vd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op) order by p.id limit 1;
  select p.id into pd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op,vd) order by p.id limit 1;
  select p.id into outra from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=tbo and p.id not in (adm,vw,op,vd,pd) limit 1;
  select id into sup from profiles where role='super_admin' and is_active order by id limit 1;
  update user_churches set is_active=false where user_id=outra and church_id=bnu;
  update profiles set role='viewer' where id=vw;
  update profiles set role='operator' where id=op;
  update user_churches set is_active=false where user_id=vd and church_id=bnu;
  update profiles set is_active=false where id=pd;
  delete from user_churches where user_id = sup and church_id in (bnu, tbo);  -- super_admin sem vinculo com as pastas testadas
  uids := array[null, vw, op, outra, vd, pd, adm, sup, sup];  -- hoje ha um unico super_admin: a ultima persona e o mesmo, com o perfil desativado
  pastas := array[bnu::text, tbo::text, nova::text];
  perform set_config('storage.allow_delete_query','true',true); -- o storage bloqueia DELETE direto; a RLS continua valendo
  mal := array['nao-e-uuid/logo.png', 'logo.png', upper(bnu::text) || '/logo.png', bnu::text || '/sub/logo.png'];  -- cada persona usa nomes proprios (sufixo i)

  select 'politicas: logos_auth_upload=' || count(*) filter (where policyname='logos_auth_upload')
      || ' church_logos_obj_*=' || count(*) filter (where policyname like 'church_logos_obj_%')
      || ' logos_public_read=' || count(*) filter (where policyname='logos_public_read')
    into out from pg_policies where schemaname='storage' and tablename='objects';

  for i in 1..array_length(nomes,1) loop
    if nomes[i] = 'SUPER_PERFIL_DESATIVADO' then update profiles set is_active=false where id=sup; end if;
    -- semente (como dono, antes de assumir a persona)
    for j in 1..3 loop
      insert into storage.objects (bucket_id, name) values ('church-logos', pastas[j] || '/seed.png') on conflict do nothing;
    end loop;
    if uids[i] is null then
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
      execute 'set local role anon';
    else
      perform set_config('request.jwt.claims', json_build_object('sub',uids[i],'role','authenticated')::text, true);
      execute 'set local role authenticated';
    end if;
    linha := ' | ' || nomes[i];
    for j in 1..3 loop
      p := pastas[j];
      linha := linha || ' [' || rot[j];
      begin insert into storage.objects (bucket_id, name) values ('church-logos', p || '/n' || i || '.png'); r := 'ok';
      exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'ERRO ' || sqlstate; end;
      linha := linha || ' ins=' || r;
      begin update storage.objects set metadata = '{"t":1}'::jsonb where bucket_id='church-logos' and name = p || '/seed.png'; get diagnostics n = row_count; r := n::text;
      exception when others then r := 'ERRO ' || sqlstate; end;
      linha := linha || ' upd=' || r;
      begin insert into storage.objects (bucket_id, name, metadata) values ('church-logos', p || '/seed.png', '{"t":2}'::jsonb)
              on conflict (bucket_id, name collate "C") where archived_at is null do update set metadata = excluded.metadata; r := 'ok';
      exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'ERRO ' || sqlstate; end;
      linha := linha || ' ups=' || r;
      begin delete from storage.objects where bucket_id='church-logos' and name = p || '/seed.png'; get diagnostics n = row_count; r := n::text;
      exception when others then r := 'ERRO ' || sqlstate; end;
      linha := linha || ' del=' || r || ']';
    end loop;
    if nomes[i] in ('ADMIN_BNU','SUPER_SEM_VINCULO') then
      for j in 1..array_length(mal,1) loop
        begin insert into storage.objects (bucket_id, name) values ('church-logos', regexp_replace(mal[j], '\.png$', i || '.png')); r := 'ok';
        exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'ERRO ' || sqlstate; end;
        linha := linha || ' ' || mrot[j] || '=' || r;
      end loop;
      -- mover um arquivo da propria pasta para a pasta de outra igreja (with check do UPDATE)
      reset role; insert into storage.objects (bucket_id, name) values ('church-logos', bnu::text || '/mover.png') on conflict do nothing;
      if nomes[i]='ANON' then execute 'set local role anon'; else execute 'set local role authenticated'; end if;
      begin update storage.objects set name = tbo::text || '/movido.png' where bucket_id='church-logos' and name = bnu::text || '/mover.png'; get diagnostics n = row_count; r := case when n=1 then 'ok' else 'bloqueado' end;
      exception when insufficient_privilege then r := 'bloqueado'; when others then r := 'ERRO ' || sqlstate; end;
      linha := linha || ' mover_para_tbo=' || r;
    end if;
    execute 'reset role';
    out := out || linha;
  end loop;
  raise exception 'RESULTADO %', out;
end $t$;
