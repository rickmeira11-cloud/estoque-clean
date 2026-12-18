-- Teste generico de RLS de escrita (migrations A-D da varredura). Tudo desfeito (raise exception no fim).
-- Para testar ANTES de aplicar, cole a(s) migration(s) antes do bloco, na mesma execucao.
-- Por tabela e persona imprime: SEL/INS/UPD/DEL  (SEL = linhas da BNU visiveis; INS ok|bloq|ERRO<sqlstate>; UPD/DEL = linhas afetadas, '>=1' se varias;
--   'bloq' = sem privilegio). Personas: ANON, VIEWER, OPERATOR, ADMIN_BNU, OUTRA_IGREJA (admin so da TBO), VINCULO_DESATIVADO, PERFIL_DESATIVADO.
-- Leitura esperada: so ADMIN_BNU/VIEWER/OPERATOR veem (>0). Escrita esperada por grupo:
--   admin: locations, events, product_categories, recurring_events   operador (admin/operator): product_locations, ministry_schedule_members
--   Migration C: leitura = qualquer vinculo ativo (viewer/operator/admin); escrita admin: churches(update; insert so super), ministries, event_types/_fields/attachments/field_members/field_values,
--   small_groups(+members), products delete; operator (admin/operator): products insert/update, stock_movements insert, ministry_schedules insert/update, physical_inventories(+items) insert/update.
--   audit_log insert: qualquer vinculo ativo (viewer e operator tambem)   Store (store_sale_items, commission_tiers, commissions, sales_goals, product_variants): ninguem de sessao escreve.
--   Migration E (store_*): leitura = qualquer vinculo ativo; store_orders/products/sales insert e orders/products update = operator (admin/operator); store_products delete = admin; demais store_* sem escrita de sessao.
--   'ok(dup)' tambem cobre 23502/23503/23514 (a RLS deixou passar e a constraint barrou); DEL 'fk' = RLS permitiu e uma FK barrou.
-- 'ok(dup)' = a RLS deixou passar e a unicidade barrou (conta como permitido). Qualquer 'ERRO' e falha do teste. Sem e-mails reais: o repositorio e publico.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid;
  adm uuid; vw uuid; op uuid; outra uuid; vd uuid; pd uuid;
  v_prod uuid; v_loc uuid; v_et uuid; v_etf uuid; v_evt uuid; v_sg uuid; v_inv uuid; v_mem uuid; v_sched uuid; v_mm uuid; v_min uuid; sid uuid; k int; i int; n int;
  nomes text[] := array['ANON','VIEWER','OPERATOR','ADMIN_BNU','OUTRA_IGREJA','VINCULO_DESATIVADO','PERFIL_DESATIVADO'];
  uids uuid[]; out text := ''; sel text; ins text; upd text; del text; tab text;
  tabs text[] := array['locations','ministry_schedule_members','events','product_categories','recurring_events','product_locations','audit_log','store_sale_items','store_commission_tiers','store_commissions','store_sales_goals','store_product_variants','churches','products','stock_movements','ministry_schedules','ministries','physical_inventories','physical_inventory_items','event_types','event_type_fields','event_attachments','event_field_members','event_field_values','small_groups','small_group_members','store_account_movements','store_accounts','store_card_brands','store_card_rates','store_cash_closing','store_cash_movements','store_cash_sessions','store_order_items','store_orders','store_payable_items','store_payables','store_people','store_product_images','store_products','store_receivable_items','store_receivables','store_return_items','store_returns','store_sale_installments','store_sales','store_settings','store_stock_entries','store_stock_entry_items'];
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
  update profiles set church_id=tbo where id=outra; -- perfil simulado da OUTRA_IGREJA aponta para a propria igreja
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
  -- pais das tabelas da Migration C (criados como superusuario; tudo desfeito no fim)
  select id into v_mem from members where church_id=bnu limit 1;
  insert into event_types(church_id,name) values (bnu,'TESTE seed') returning id into v_et;
  insert into event_type_fields(event_type_id,field_key,label,field_type) values (v_et,'teste_seed','TESTE seed','text') returning id into v_etf;
  insert into events(church_id,name) values (bnu,'TESTE seed pai') returning id into v_evt;
  insert into small_groups(church_id,name,weekday,time) values (bnu,'TESTE seed pai','quarta','19:00') returning id into v_sg;
  insert into physical_inventories(church_id,name) values (bnu,'TESTE seed pai') returning id into v_inv;

  -- sementes (linhas existentes que cada persona tenta ler/alterar/apagar)
  seeds := array[
    null,
    format($f$insert into ministry_schedule_members(schedule_id,member_id) values (%L,%L) returning id$f$, v_sched, v_mm),
    format($f$insert into events(church_id,name) values (%L,'TESTE seed') returning id$f$, bnu),
    format($f$insert into product_categories(church_id,name) values (%L,'TESTE seed') returning id$f$, bnu),
    format($f$insert into recurring_events(church_id,name,weekday) values (%L,'TESTE seed',1) returning id$f$, bnu),
    format($f$insert into product_locations(church_id,product_id,location_id) values (%L,%L,%L) returning id$f$, bnu, v_prod, v_loc),
    format($f$insert into audit_log(church_id,user_id) values (%L,null) returning id$f$, bnu),
    null,null,null,null,null,
    null,
    format($f$insert into products(church_id,name) values (%L,'TESTE seed') returning id$f$, bnu),
    format($f$insert into stock_movements(church_id,product_id,quantity,type) values (%L,%L,1,'in') returning id$f$, bnu, v_prod),
    format($f$insert into ministry_schedules(ministry_id,church_id,title,scheduled_date) values (%L,%L,'TESTE seed 2',current_date) returning id$f$, v_min, bnu),
    format($f$insert into ministries(church_id,name) values (%L,'TESTE seed') returning id$f$, bnu),
    format($f$insert into physical_inventories(church_id,name) values (%L,'TESTE seed') returning id$f$, bnu),
    format($f$insert into physical_inventory_items(inventory_id,product_id,location_id) values (%L,%L,%L) returning id$f$, v_inv, v_prod, v_loc),
    format($f$insert into event_types(church_id,name) values (%L,'TESTE seed 2') returning id$f$, bnu),
    format($f$insert into event_type_fields(event_type_id,field_key,label,field_type) values (%L,'teste_seed2','TESTE seed 2','text') returning id$f$, v_et),
    format($f$insert into event_attachments(event_id,file_path,file_name) values (%L,'teste/seed','seed') returning id$f$, v_evt),
    format($f$insert into event_field_members(event_id,field_id,member_id) values (%L,%L,%L) returning id$f$, v_evt, v_etf, v_mem),
    format($f$insert into event_field_values(event_id,field_id) values (%L,%L) returning id$f$, v_evt, v_etf),
    format($f$insert into small_groups(church_id,name,weekday,time) values (%L,'TESTE seed 2','quarta','19:00') returning id$f$, bnu),
    format($f$insert into small_group_members(small_group_id,member_id) values (%L,%L) returning id$f$, v_sg, v_mem),
    format($f$select id from public.store_account_movements where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_accounts where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_card_brands where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_card_rates where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_cash_closing where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_cash_movements where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_cash_sessions where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_order_items where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_orders where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_payable_items where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_payables where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_people where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_product_images where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_products where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_receivable_items where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_receivables where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_return_items where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_returns where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_sale_installments where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_sales where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_settings where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_stock_entries where church_id=%L limit 1$f$, bnu),
    format($f$select id from public.store_stock_entry_items where church_id=%L limit 1$f$, bnu)];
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
    format($f$insert into store_product_variants(product_id,church_id) values (gen_random_uuid(),%L)$f$, bnu),
    $f$insert into churches(name) values ('TESTE ins')$f$,
    format($f$insert into products(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into stock_movements(church_id,product_id,quantity,type) values (%L,%L,1,'in')$f$, bnu, v_prod),
    format($f$insert into ministry_schedules(ministry_id,church_id,title,scheduled_date) values (%L,%L,'TESTE ins',current_date)$f$, v_min, bnu),
    format($f$insert into ministries(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into physical_inventories(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into physical_inventory_items(inventory_id,product_id,location_id) values (%L,%L,%L)$f$, v_inv, v_prod, v_loc),
    format($f$insert into event_types(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into event_type_fields(event_type_id,field_key,label,field_type) values (%L,'teste_ins','TESTE ins','text')$f$, v_et),
    format($f$insert into event_attachments(event_id,file_path,file_name) values (%L,'teste/ins','ins')$f$, v_evt),
    format($f$insert into event_field_members(event_id,field_id,member_id) values (%L,%L,%L)$f$, v_evt, v_etf, v_mem),
    format($f$insert into event_field_values(event_id,field_id) values (%L,%L)$f$, v_evt, v_etf),
    format($f$insert into small_groups(church_id,name,weekday,time) values (%L,'TESTE ins','quarta','19:00')$f$, bnu),
    format($f$insert into small_group_members(small_group_id,member_id) values (%L,%L)$f$, v_sg, v_mem),
    format($f$insert into public.store_account_movements(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_accounts(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_card_brands(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_card_rates(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_cash_closing(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_cash_movements(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_cash_sessions(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_order_items(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_orders(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_payable_items(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_payables(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_people(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_product_images(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_products(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_receivable_items(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_receivables(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_return_items(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_returns(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_sale_installments(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_sales(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_settings(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_stock_entries(church_id) values (%L)$f$, bnu),
    format($f$insert into public.store_stock_entry_items(church_id) values (%L)$f$, bnu)];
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
    format('select count(*) from public.store_product_variants where church_id=%L', bnu),
    format('select count(*) from public.churches where id=%L', bnu),
    format('select count(*) from public.products where church_id=%L', bnu),
    format('select count(*) from public.stock_movements where church_id=%L', bnu),
    format('select count(*) from public.ministry_schedules where church_id=%L', bnu),
    format('select count(*) from public.ministries where church_id=%L', bnu),
    format('select count(*) from public.physical_inventories where church_id=%L', bnu),
    format('select count(*) from public.physical_inventory_items where inventory_id=%L', v_inv),
    format('select count(*) from public.event_types where church_id=%L', bnu),
    format('select count(*) from public.event_type_fields where event_type_id=%L', v_et),
    format('select count(*) from public.event_attachments where event_id=%L', v_evt),
    format('select count(*) from public.event_field_members where event_id=%L', v_evt),
    format('select count(*) from public.event_field_values where event_id=%L', v_evt),
    format('select count(*) from public.small_groups where church_id=%L', bnu),
    format('select count(*) from public.small_group_members where small_group_id=%L', v_sg),
    format('select count(*) from public.store_account_movements where church_id=%L', bnu),
    format('select count(*) from public.store_accounts where church_id=%L', bnu),
    format('select count(*) from public.store_card_brands where church_id=%L', bnu),
    format('select count(*) from public.store_card_rates where church_id=%L', bnu),
    format('select count(*) from public.store_cash_closing where church_id=%L', bnu),
    format('select count(*) from public.store_cash_movements where church_id=%L', bnu),
    format('select count(*) from public.store_cash_sessions where church_id=%L', bnu),
    format('select count(*) from public.store_order_items where church_id=%L', bnu),
    format('select count(*) from public.store_orders where church_id=%L', bnu),
    format('select count(*) from public.store_payable_items where church_id=%L', bnu),
    format('select count(*) from public.store_payables where church_id=%L', bnu),
    format('select count(*) from public.store_people where church_id=%L', bnu),
    format('select count(*) from public.store_product_images where church_id=%L', bnu),
    format('select count(*) from public.store_products where church_id=%L', bnu),
    format('select count(*) from public.store_receivable_items where church_id=%L', bnu),
    format('select count(*) from public.store_receivables where church_id=%L', bnu),
    format('select count(*) from public.store_return_items where church_id=%L', bnu),
    format('select count(*) from public.store_returns where church_id=%L', bnu),
    format('select count(*) from public.store_sale_installments where church_id=%L', bnu),
    format('select count(*) from public.store_sales where church_id=%L', bnu),
    format('select count(*) from public.store_settings where church_id=%L', bnu),
    format('select count(*) from public.store_stock_entries where church_id=%L', bnu),
    format('select count(*) from public.store_stock_entry_items where church_id=%L', bnu)];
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
    format('update public.store_product_variants set church_id=church_id where church_id=%L', bnu),
    format('update public.churches set name=name where id=%L', bnu),
    format('update public.products set church_id=church_id where church_id=%L', bnu),
    format('update public.stock_movements set church_id=church_id where church_id=%L', bnu),
    format('update public.ministry_schedules set church_id=church_id where church_id=%L', bnu),
    format('update public.ministries set church_id=church_id where church_id=%L', bnu),
    format('update public.physical_inventories set church_id=church_id where church_id=%L', bnu),
    format('update public.physical_inventory_items set inventory_id=inventory_id where inventory_id=%L', v_inv),
    format('update public.event_types set church_id=church_id where church_id=%L', bnu),
    format('update public.event_type_fields set label=label where event_type_id=%L', v_et),
    format('update public.event_attachments set file_name=file_name where event_id=%L', v_evt),
    format('update public.event_field_members set event_id=event_id where event_id=%L', v_evt),
    format('update public.event_field_values set event_id=event_id where event_id=%L', v_evt),
    format('update public.small_groups set church_id=church_id where church_id=%L', bnu),
    format('update public.small_group_members set small_group_id=small_group_id where small_group_id=%L', v_sg),
    format('update public.store_account_movements set church_id=church_id where church_id=%L', bnu),
    format('update public.store_accounts set church_id=church_id where church_id=%L', bnu),
    format('update public.store_card_brands set church_id=church_id where church_id=%L', bnu),
    format('update public.store_card_rates set church_id=church_id where church_id=%L', bnu),
    format('update public.store_cash_closing set church_id=church_id where church_id=%L', bnu),
    format('update public.store_cash_movements set church_id=church_id where church_id=%L', bnu),
    format('update public.store_cash_sessions set church_id=church_id where church_id=%L', bnu),
    format('update public.store_order_items set church_id=church_id where church_id=%L', bnu),
    format('update public.store_orders set church_id=church_id where church_id=%L', bnu),
    format('update public.store_payable_items set church_id=church_id where church_id=%L', bnu),
    format('update public.store_payables set church_id=church_id where church_id=%L', bnu),
    format('update public.store_people set church_id=church_id where church_id=%L', bnu),
    format('update public.store_product_images set church_id=church_id where church_id=%L', bnu),
    format('update public.store_products set church_id=church_id where church_id=%L', bnu),
    format('update public.store_receivable_items set church_id=church_id where church_id=%L', bnu),
    format('update public.store_receivables set church_id=church_id where church_id=%L', bnu),
    format('update public.store_return_items set church_id=church_id where church_id=%L', bnu),
    format('update public.store_returns set church_id=church_id where church_id=%L', bnu),
    format('update public.store_sale_installments set church_id=church_id where church_id=%L', bnu),
    format('update public.store_sales set church_id=church_id where church_id=%L', bnu),
    format('update public.store_settings set church_id=church_id where church_id=%L', bnu),
    format('update public.store_stock_entries set church_id=church_id where church_id=%L', bnu),
    format('update public.store_stock_entry_items set church_id=church_id where church_id=%L', bnu)];

  for k in 1..array_length(tabs,1) loop
    if seeds[k] is not null then execute seeds[k] into sid; sids := sids || sid; else sids := sids || gen_random_uuid(); end if;
  end loop;

  for k in 1..array_length(tabs,1) loop
    tab := tabs[k]; out := out || E'\n' || tab || ':';
    for i in 1..array_length(nomes,1) loop
      if uids[i] is null then perform set_config('request.jwt.claims','{}',true); set local role anon;
      else perform set_config('request.jwt.claims', json_build_object('sub',uids[i],'role','authenticated')::text, true); set local role authenticated; end if;
      begin execute sels[k] into n; sel := n::text; exception when others then sel := 'bloq'; end;
      begin execute inss[k]; ins := 'ok'; exception when others then ins := case when sqlstate='42501' then 'bloq' when sqlstate in ('23505','23502','23503','23514') then 'ok(dup)' else 'ERRO'||sqlstate end; end;
      begin execute upds[k]; get diagnostics n = row_count; upd := case when n>1 then '>=1' else n::text end; exception when others then upd := 'bloq'; end;
      begin execute format('delete from public.%I where id=%L', tab, sids[k]); get diagnostics n = row_count; del := n::text; exception when others then del := case when sqlstate='23503' then 'fk' else 'bloq' end; end;
      reset role;
      out := out || ' ' || nomes[i] || '=' || sel || '/' || ins || '/' || upd || '/' || del;
      -- reposicao da semente apagada, para a proxima persona
      if del = '1' and seeds[k] is not null then execute seeds[k] into sid; sids[k] := sid; end if;
    end loop;
  end loop;
  -- Migration D: nenhuma politica pode ficar TO public (esperado 0); e anon sem privilegio em nenhuma tabela
  select count(*) into n from pg_policies where schemaname='public' and 'public' = any(roles);
  out := out || E'\npoliticas_public=' || n;
  -- Migration E: nenhuma politica de store_* pode depender de get_my_profile()/profiles (esperado 0)
  select count(*) into n from pg_policies where schemaname='public' and tablename like 'store\_%' and (qual ilike '%get_my_profile%' or with_check ilike '%get_my_profile%' or qual ilike '%profiles%' or with_check ilike '%profiles%');
  out := out || E'\nstore_policies_get_my_profile=' || n;
  raise exception E'RESULTADO %', out;
end $t$;
