-- Teste de RLS das 4 tabelas de patrimonio (migrations 14 e 15). Tudo desfeito (raise exception no fim).
-- Para testar ANTES de aplicar, cole as migrations 14 e 15 antes do bloco, na mesma execucao.
-- Formato: CENARIO pat=sel/ins/upd/del man=... mov=... pend=...   (sel = linhas da BNU visiveis; ins ok|bloq; upd/del = linhas afetadas)
-- Esperado:
--   ANON, VIEWER... : leitura por vinculo ativo; escrita so admin; pend so admin.
--   ANON      todas as tabelas bloq (sem privilegio)            VIEWER/OPERATOR  sel=N ins=bloq upd=0 del=0; pend sel=0 ins=bloq
--   OUTRA_IGREJA/VINCULO_DESATIVADO/PERFIL_DESATIVADO  sel=0 ins=bloq upd=0 del=0 (todas)
--   ADMIN_BNU sel=N ins=ok upd>=1 del=1 (todas, inclusive pend)
--   + truncate_authenticated=0 trigger_ref_authenticated=0 (nenhuma tabela de public)
-- 'ERRO' (sqlstate fora de 42501) = falha de teste. Sem e-mails reais: o repositorio e publico.
do $t$
declare bnu uuid := '8db14705-9da8-4844-8b01-a73845297831'; tbo uuid;
  adm uuid; vw uuid; op uuid; outra uuid; vd uuid; pd uuid;
  s_pat uuid; s_man uuid; s_mov uuid; s_pen uuid; bem uuid;
  nomes text[] := array['ANON','VIEWER','OPERATOR','OUTRA_IGREJA','VINCULO_DESATIVADO','PERFIL_DESATIVADO','ADMIN_BNU'];
  uids uuid[]; i int; tab text; out text := ''; n int; r text; sel text; ins text; upd text; del text;
  tabelas text[] := array['patrimonio','patrimonio_manutencoes','patrimonio_movimentacoes','patrimonio_pending_changes'];
  curtos text[] := array['pat','man','mov','pend'];
  ins_sql text[]; sids uuid[];
begin
  select id into tbo from churches where name='POIEMA TBO';
  select p.id into adm from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 order by p.id limit 1;
  select p.id into vw from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id<>adm order by p.id limit 1;
  select p.id into op from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw) order by p.id limit 1;
  select p.id into vd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op) order by p.id limit 1;
  select p.id into pd from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=bnu and (select count(*) from user_churches x where x.user_id=p.id and x.is_active)=1 and p.id not in (adm,vw,op,vd) order by p.id limit 1;
  select p.id into outra from profiles p join user_churches uc on uc.user_id=p.id where p.role='admin' and p.is_active and uc.is_active and uc.church_id=tbo and p.id not in (adm,vw,op,vd,pd) limit 1;
  update user_churches set is_active=false where user_id=outra and church_id=bnu;   -- admin so da TBO
  update profiles set role='viewer' where id=vw;
  update profiles set role='operator' where id=op;
  update user_churches set is_active=false where user_id=vd and church_id=bnu;       -- vinculo desativado
  update profiles set is_active=false where id=pd;                                   -- perfil desativado
  uids := array[null, vw, op, outra, vd, pd, adm];

  select id into bem from patrimonio where church_id=bnu limit 1;
  insert into patrimonio(church_id,name) values (bnu,'TESTE seed') returning id into s_pat;
  insert into patrimonio_manutencoes(church_id,patrimonio_id,date,description) values (bnu,bem,current_date,'TESTE seed') returning id into s_man;
  insert into patrimonio_movimentacoes(church_id,patrimonio_id,type) values (bnu,bem,'entrada') returning id into s_mov;
  insert into patrimonio_pending_changes(church_id,change_type) values (bnu,'criar') returning id into s_pen;
  sids := array[s_pat, s_man, s_mov, s_pen];
  ins_sql := array[
    format($f$insert into patrimonio(church_id,name) values (%L,'TESTE ins')$f$, bnu),
    format($f$insert into patrimonio_manutencoes(church_id,patrimonio_id,date,description) values (%L,%L,current_date,'TESTE ins')$f$, bnu, bem),
    format($f$insert into patrimonio_movimentacoes(church_id,patrimonio_id,type) values (%L,%L,'entrada')$f$, bnu, bem),
    format($f$insert into patrimonio_pending_changes(church_id,change_type) values (%L,'criar')$f$, bnu)];

  for i in 1..array_length(nomes,1) loop
    out := out || case when i>1 then ' | ' else '' end || nomes[i];
    if uids[i] is null then perform set_config('request.jwt.claims','{}',true); set local role anon;
    else perform set_config('request.jwt.claims', json_build_object('sub',uids[i],'role','authenticated')::text, true); set local role authenticated; end if;
    for k in 1..4 loop
      tab := tabelas[k];
      begin execute format('select count(*) from public.%I where church_id=%L', tab, bnu) into n; sel := n::text;
      exception when others then sel := 'bloq'; end;
      begin execute ins_sql[k]; ins := 'ok'; exception when others then ins := case when sqlstate='42501' then 'bloq' else 'ERRO'||sqlstate end; end;
      begin execute format('update public.%I set church_id=church_id where church_id=%L', tab, bnu); get diagnostics n = row_count; upd := n::text;
      exception when others then upd := 'bloq'; end;
      begin execute format('delete from public.%I where id=%L', tab, sids[k]); get diagnostics n = row_count; del := n::text;
      exception when others then del := 'bloq'; end;
      out := out || ' ' || curtos[k] || '=' || sel || '/' || ins || '/' || case when upd ~ '^\d+$' and upd::int > 1 then '>=1' else upd end || '/' || del;
    end loop;
    reset role;
  end loop;

  select count(*) into n from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v','m') and has_table_privilege('authenticated', c.oid, 'truncate');
  out := out || ' | truncate_authenticated=' || n;
  select count(*) into n from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','p','v','m') and (has_table_privilege('authenticated', c.oid, 'trigger') or has_table_privilege('authenticated', c.oid, 'references'));
  out := out || ' trigger_ref_authenticated=' || n;
  raise exception 'RESULTADO %', out;
end $t$;
