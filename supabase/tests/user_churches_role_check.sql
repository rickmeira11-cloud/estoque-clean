-- Teste (rollback) da migration 20261231000001. Rodar em um bloco, com a migration colada antes.
-- Usa uma linha existente de user_churches so dentro da transacao; termina em raise exception, entao nada persiste.
do $t$
declare id1 uuid; out text := ''; r text;
begin
  select id into id1 from public.user_churches limit 1;
  out := out || ' tem_linha=' || case when id1 is not null then 'PASS' else 'FAIL' end;
  for r in select unnest(array['super_admin', 'admin', 'gerente', 'operator', 'viewer']) loop
    begin
      update public.user_churches set role = r where id = id1;
      out := out || ' aceita_' || r || '=PASS';
    exception when others then out := out || ' aceita_' || r || '=FAIL(' || sqlstate || ')'; end;
  end loop;
  for r in select unnest(array['xpto', '', 'Admin', 'owner']) loop
    begin
      update public.user_churches set role = r where id = id1;
      out := out || ' recusa_' || r || '=FAIL';
    exception when check_violation then out := out || ' recusa_' || r || '=PASS'; end;
  end loop;
  begin
    update public.user_churches set role = null where id = id1;
    out := out || ' recusa_nulo=FAIL';
  exception when not_null_violation then out := out || ' recusa_nulo=PASS'; end;
  raise exception 'RESULTADO:%', out;
end $t$;
