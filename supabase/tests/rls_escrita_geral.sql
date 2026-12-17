-- Teste generico de RLS de escrita (migrations A-D da varredura). Tudo desfeito (raise exception no fim).
-- Para testar ANTES de aplicar, cole a(s) migration(s) antes do bloco, na mesma execucao.
-- Por tabela e persona imprime: SEL/INS/UPD/DEL  (SEL = linhas da BNU visiveis; INS ok|bloq|ERRO<sqlstate>; UPD/DEL = linhas afetadas, '>=1' se varias;
--   'bloq' = sem privilegio). Personas: ANON, VIEWER, OPERATOR, ADMIN_BNU, OUTRA_IGREJA (admin so da TBO), VINCULO_DESATIVADO, PERFIL_DESATIVADO.
-- Leitura esperada: so ADMIN_BNU/VIEWER/OPERATOR veem (>0). Escrita esperada por grupo:
--   admin: locations, events, product_categories, recurring_events   operador (admin/operator): product_locations, ministry_schedule_members
--   audit_log insert: qualquer vinculo ativo (viewer e operator tambem)   Store (store_sale_items, commission_tiers, commissions, sales_goals, product_variants): ninguem de sessao escreve.
-- 'ok(dup)' = a RLS deixou passar e a unicidade barrou (conta como permitido). Qualquer 'ERRO' e falha do teste. Sem e-mails reais: o repositorio e publico.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid;
  adm uuid; vw uuid; op uuid; outra uuid; vd uuid; pd uuid;
  v_prod uuid; v_loc uuid; v_sched uuid; v_mm uuid; v_min uuid; sid uuid; k int; i int; n int;
  nomes text[] := array['ANON','VIEWER','OPERATOR','ADMIN_BNU','OUTRA_IGREJA','VINCULO_DESATIVADO','PERFIL_DESATIVADO'];
  uids uuid[]; out text := ''; sel text; ins text; upd text; del text; tab text;
  tabs text[] := array['locations','ministry_schedule_members','events','product_categories','recurring_events','product_locations','audit_log','store_sale_items','store_commission_tiers','store_commissions','store_sales_goals','store_product_variants'];
  seeds text[]; inss text[]; upds text[]; sels text[]; sids uuid[] := array[]::uuid[];
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vw from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id<>adm order by p.id limit 1;
  select p.id into op from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw) order by p.id limit 1;
  select p.id into vd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op) order by p.id limit 1;
  select p.id into pd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op,vd) order by p.id limit 1;
  select p.id into outra from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=tbo and p.id not in (adm,vw,op,vd,pd) limit 1;
  update user_churches set is_active=false where user_id=outra and church_id=bnu;
  update profiles set role='viewer' where id=vw;
  update profiles set role='operator' where id=op;
  update user_churches set is_active=false where user_id=vd and church_id=bnu;
  update profiles set is_active=false where id=pd;
  uids := array[null, vw, op, adm, outra, vd, pd];

  select id into v_prod from products where church_id=bnu limit 1;
  select id into v_min from ministries where church_id=bnu limit 1;
  select id into v_mm from ministry_members where church_id=bnu limit 1;
  insert into locations(church_id,name) values (bnu,'TESTE seed loc') returning id into v_loc;
  insert into ministry_schedules(ministry_id,church_id,title,scheduled_date) values (v_min,bnu,'TESTE seed',current_date) returning id into v_sched;

  -- sementes (linhas existentes que cada persona tenta ler/alterar/apagar)
  seeds := array[
    null,
    format($f$insert into ministry_schedule_members(schedule_id,member_id) values (%L,%L) returning id$f$, v_sched, v_mm),
    format($f$insert into events(church_id,name) values (%L,'TESTE seed') returning id$f$, bnu),
    format($f$insert into product_categories(church_id,name) values (%L,'TESTE seed') returning id$f$, bnu),
    format($f$insert into recurring_events(church_id,name,weekday) values (%L,'TESTE seed',1) returning id$f$, bnu),
    format($f$insert into product_locations(church_id,product_id,location_id) values (%L,%L,%L) returning id$f$, bnu, v_prod, v_loc),
    format($f$insert into audit_log(church_id,user_id) values (%L,null) returning id$f$, bnu),
    null,null,null,null,null];
  inss := array[
    format($f$insert into locations(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into ministry_schedule_members(schedule_id,member_id) values (%L,%L)$f$, v_sched, v_mm),
    format($f$insert into events(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into product_categories(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into recurring_events(church_id,name,weekday) values (%L,'TESTE ins',1)$f$, bnu),
    format($f$insert into product_locations(church_id,product_id,location_id) values (%L,%L,%L)$f$, bnu, v_prod, v_loc),
    format($f$insert into audit_log(church_id,user_id) values (%L,null)$f$, bnu),
    format($f$insert into store_sale_items(sale_id,product_id,quantity,unit_price) values (gen_random_uuid(),gen_random_uuid(),1,1)$f$),
    format($f$insert into store_commission_tiers(church_id,person_id,min_amount,commission_pct) values (%L,gen_random_uuid(),1,1)$f$, bnu),
    format($f$insert into store_commissions(church_id,sale_id,person_id,sale_total,commission_pct,commission_amount) values (%L,gen_random_uuid(),gen_random_uuid(),1,1,1)$f$, bnu),
    format($f$insert into store_sales_goals(church_id,name,target_amount,start_date,end_date) values (%L,'TESTE',1,current_date,current_date)$f$, bnu),
    format($f$insert into store_product_variants(product_id,church_id) values (gen_random_uuid(),%L)$f$, bnu)];
  -- linhas da BNU visiveis / alteraveis (as tabelas sem church_id passam pelo pai)
  sels := array[
    format('select count(*) from public.locations where church_id=%L', bnu),
    format('select count(*) from public.ministry_schedule_members where schedule_id=%L', v_sched),
    format('select count(*) from public.events where church_id=%L', bnu),
    format('select count(*) from public.product_categories where church_id=%L', bnu),
    format('select count(*) from public.recurring_events where church_id=%L', bnu),
    format('select count(*) from public.product_locations where church_id=%L', bnu),
    format('select count(*) from public.audit_log where church_id=%L', bnu),
    'select count(*) from public.store_sale_items',
    format('select count(*) from public.store_commission_tiers where church_id=%L', bnu),
    format('select count(*) from public.store_commissions where church_id=%L', bnu),
    format('select count(*) from public.store_sales_goals where church_id=%L', bnu),
    format('select count(*) from public.store_product_variants where church_id=%L', bnu)];
  upds := array[
    format('update public.locations set church_id=church_id where church_id=%L', bnu),
    format('update public.ministry_schedule_members set schedule_id=schedule_id where schedule_id=%L', v_sched),
    format('update public.events set church_id=church_id where church_id=%L', bnu),
    format('update public.product_categories set church_id=church_id where church_id=%L', bnu),
    format('update public.recurring_events set church_id=church_id where church_id=%L', bnu),
    format('update public.product_locations set church_id=church_id where church_id=%L', bnu),
    format('update public.audit_log set church_id=church_id where church_id=%L', bnu),
    'update public.store_sale_items set quantity=quantity',
    format('update public.store_commission_tiers set church_id=church_id where church_id=%L', bnu),
    format('update public.store_commissions set church_id=church_id where church_id=%L', bnu),
    format('update public.store_sales_goals set church_id=church_id where church_id=%L', bnu),
    format('update public.store_product_variants set church_id=church_id where church_id=%L', bnu)];

  for k in 1..array_length(tabs,1) loop
    if seeds[k] is not null then execute seeds[k] into sid; sids := sids || sid; else sids := sids || gen_random_uuid(); end if;
  end loop;

  for k in 1..array_length(tabs,1) loop
    tab := tabs[k]; out := out || E'\n' || tab || ':';
    for i in 1..array_length(nomes,1) loop
      if uids[i] is null then perform set_config('request.jwt.claims','{}',true); set local role anon;
      else perform set_config('request.jwt.claims', json_build_object('sub',uids[i],'role','authenticated')::text, true); set local role authenticated; end if;
      begin execute sels[k] into n; sel := n::text; exception when others then sel := 'bloq'; end;
      begin execute inss[k]; ins := 'ok'; exception when others then ins := case when sqlstate='42501' then 'bloq' when sqlstate='23505' then 'ok(dup)' else 'ERRO'||sqlstate end; end;
      begin execute upds[k]; get diagnostics n = row_count; upd := case when n>1 then '>=1' else n::text end; exception when others then upd := 'bloq'; end;
      begin execute format('delete from public.%I where id=%L', tab, sids[k]); get diagnostics n = row_count; del := n::text; exception when others then del := 'bloq'; end;
      reset role;
      out := out || ' ' || nomes[i] || '=' || sel || '/' || ins || '/' || upd || '/' || del;
      -- reposicao da semente apagada, para a proxima persona
      if del = '1' and seeds[k] is not null then execute seeds[k] into sid; sids[k] := sid; end if;
    end loop;
  end loop;
  raise exception E'RESULTADO %', out;
end $t$;
