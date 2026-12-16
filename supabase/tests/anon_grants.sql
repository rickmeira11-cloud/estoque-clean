-- Teste: o papel anon não acessa nenhuma tabela do schema public (migrations 07 e 08), e quem está logado continua lendo.
-- Tudo é desfeito (raise exception no fim). Para testar ANTES de aplicar, cole as migrations 07 e 08 antes do bloco.
-- Esperado: anon_com_privilegio=0 (nenhuma tabela/view com grant para anon) e cada leitura de anon = bloqueado;
--           logado: user_churches>0 churches>0 store_banks>0. Qualquer 'PERMITIDO' é falha.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; adm uuid; t text; n int; out text := ''; ruim text := '';
begin
  select count(*) into n from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v','m','p')
    and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update')
         or has_table_privilege('anon', c.oid, 'delete') or has_table_privilege('anon', c.oid, 'truncate'));
  out := 'anon_com_privilegio=' || n;
  set local role anon;
  foreach t in array array['churches','event_attachments','event_field_members','event_field_values','event_type_fields','event_types','physical_inventories','physical_inventory_items','product_location_balance','small_group_members','small_groups','user_churches','store_banks','store_products','store_sales','store_settings','members','ministry_members'] loop
    begin execute format('select count(*) from public.%I', t); ruim := ruim || ' ' || t;
    exception when insufficient_privilege then null; end;
  end loop;
  begin delete from public.user_churches; ruim := ruim || ' user_churches(delete)'; exception when insufficient_privilege then null; end;
  begin update public.physical_inventories set id = id; ruim := ruim || ' physical_inventories(update)'; exception when insufficient_privilege then null; end;
  begin truncate public.physical_inventory_items; ruim := ruim || ' physical_inventory_items(truncate)'; exception when insufficient_privilege then null; end;
  reset role;
  out := out || ' | anon_permitido=[' || ruim || ' ]';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu order by p.id limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub',adm,'role','authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from user_churches; out := out || ' | logado user_churches=' || n;
  select count(*) into n from churches; out := out || ' churches=' || n;
  select count(*) into n from store_banks; out := out || ' store_banks=' || n;
  reset role;
  raise exception 'RESULTADO %', out;
end $t$;
