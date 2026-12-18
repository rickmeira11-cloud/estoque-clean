-- Central de pendencias: funcoes de leitura para os admins/operadores da igreja ativa.
-- NAO altera nenhuma politica nem tabela. So cria 3 funcoes:
--   pendencias_base(uuid)          interna (sem EXECUTE para ninguem): fonte unica das regras, ja filtrada por papel
--   pendencias_resumo(uuid)        contagens por tipo e faixa (para o contador do menu)
--   pendencias_itens(uuid, text)   itens de um tipo (so ao abrir a tela), no maximo 200 linhas
--
-- Faixas: vencido (data anterior a hoje), hoje, prox7 (1 a 7 dias), sem_prazo (itens sem data).
-- "Hoje" e o dia em America/Sao_Paulo. O contador do menu soma so vencido + hoje.
-- Papel (igual as funcoes is_church_*; profiles.role e global, nao por igreja):
--   estoque e patrimonio -> is_church_operator;  igreja, sistema e acessos -> is_church_admin.
-- Sem responsavel nos itens (patrimonio_movimentacoes.responsible_person nao e lido).
-- Item de cadastro aguardando aprovacao sai sem nome nem e-mail.
-- Integracoes (cron_runs) e cadastros aguardando (profiles.church_id nulo) nao sao por igreja: o admin de qualquer igreja ve os mesmos.
--
-- ROLLBACK:
--   drop function if exists public.pendencias_itens(uuid, text);
--   drop function if exists public.pendencias_resumo(uuid);
--   drop function if exists public.pendencias_base(uuid);

create or replace function public.pendencias_base(p_church uuid)
returns table (tipo text, grupo text, faixa text, titulo text, detalhe text, data date, ref_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_op   boolean;
  v_adm  boolean;
begin
  if p_church is null or not public.is_church_member(p_church) then return; end if;
  v_op  := public.is_church_operator(p_church);
  v_adm := public.is_church_admin(p_church);

  if v_op then
    -- Estoque zerado
    return query
      select 'estoque_zerado'::text, 'estoque'::text, 'vencido'::text, p.name, 'Estoque zerado'::text, null::date, p.id
      from public.products p
      where p.church_id = p_church and p.is_active and p.quantity <= 0;

    -- Estoque baixo (acima de zero, ate o minimo)
    return query
      select 'estoque_baixo'::text, 'estoque'::text, 'sem_prazo'::text, p.name,
             (p.quantity || ' em estoque (minimo ' || p.min_stock || ')')::text, null::date, p.id
      from public.products p
      where p.church_id = p_church and p.is_active and p.quantity > 0 and p.quantity <= p.min_stock;

    -- Validade: vencida, hoje, ate 7 dias; de 8 a 30 dias entra sem prazo
    return query
      select 'validade'::text, 'estoque'::text,
             (case when p.expiration_date < v_hoje then 'vencido'
                   when p.expiration_date = v_hoje then 'hoje'
                   when p.expiration_date <= v_hoje + 7 then 'prox7'
                   else 'sem_prazo' end)::text,
             p.name, ('Validade ' || to_char(p.expiration_date, 'DD/MM/YYYY'))::text, p.expiration_date, p.id
      from public.products p
      where p.church_id = p_church and p.is_active
        and p.expiration_date is not null and p.expiration_date <= v_hoje + 30;

    -- Estoque parado: 30 dias ou mais sem movimentacao (ou nenhuma)
    return query
      select 'estoque_parado'::text, 'estoque'::text, 'sem_prazo'::text, 'Estoque sem movimentacao'::text,
             (case when x.ult is null then 'Nenhuma movimentacao registrada'
                   else 'Ultima movimentacao ha ' || (v_hoje - (x.ult at time zone 'America/Sao_Paulo')::date) || ' dias' end)::text,
             null::date, null::uuid
      from (select max(m.created_at) as ult from public.stock_movements m where m.church_id = p_church) x
      where x.ult is null or (v_hoje - (x.ult at time zone 'America/Sao_Paulo')::date) >= 30;

    -- Patrimonio: proxima manutencao do bem (ultima manutencao registrada de cada bem ativo)
    return query
      select 'pat_manutencao'::text, 'patrimonio'::text,
             (case when u.next_maintenance_date < v_hoje then 'vencido'
                   when u.next_maintenance_date = v_hoje then 'hoje'
                   else 'prox7' end)::text,
             u.name, ('Manutencao prevista para ' || to_char(u.next_maintenance_date, 'DD/MM/YYYY'))::text,
             u.next_maintenance_date, u.patrimonio_id
      from (
        select distinct on (m.patrimonio_id) m.patrimonio_id, m.next_maintenance_date, pt.name
        from public.patrimonio_manutencoes m
        join public.patrimonio pt on pt.id = m.patrimonio_id
        where m.church_id = p_church and pt.is_active
        order by m.patrimonio_id, m.date desc, m.created_at desc
      ) u
      where u.next_maintenance_date is not null and u.next_maintenance_date <= v_hoje + 7;

    -- Patrimonio: emprestimo em aberto (a movimentacao mais recente do bem e um emprestimo) com devolucao prevista
    return query
      select 'pat_devolucao'::text, 'patrimonio'::text,
             (case when u.expected_return_date < v_hoje then 'vencido'
                   when u.expected_return_date = v_hoje then 'hoje'
                   else 'prox7' end)::text,
             u.name, ('Devolucao prevista para ' || to_char(u.expected_return_date, 'DD/MM/YYYY'))::text,
             u.expected_return_date, u.patrimonio_id
      from (
        select distinct on (m.patrimonio_id) m.patrimonio_id, m.type, m.expected_return_date, pt.name, pt.status
        from public.patrimonio_movimentacoes m
        join public.patrimonio pt on pt.id = m.patrimonio_id
        where m.church_id = p_church and m.type in ('emprestimo', 'devolucao')
        order by m.patrimonio_id, m.created_at desc
      ) u
      where u.type = 'emprestimo' and u.status = 'emprestado'
        and u.expected_return_date is not null and u.expected_return_date <= v_hoje + 7;

    -- Patrimonio: propostas de alteracao vindas da planilha, aguardando decisao
    return query
      select 'pat_proposta'::text, 'patrimonio'::text, 'sem_prazo'::text,
             coalesce(c.proposed_data ->> 'name', c.current_data ->> 'name', c.external_id, '(sem nome)')::text,
             ('Proposta de ' || c.change_type)::text, c.created_at::date, c.id
      from public.patrimonio_pending_changes c
      where c.church_id = p_church and c.status = 'pendente';

    -- Patrimonio: bens a regularizar (sem nota, sem valor ou sem local)
    return query
      select 'pat_regularizar'::text, 'patrimonio'::text, 'sem_prazo'::text, pt.name,
             array_to_string(array[
               case when pt.nfe_key is null and pt.nfe_file_path is null then 'sem nota' end,
               case when pt.acquisition_value is null then 'sem valor' end,
               case when pt.physical_location is null then 'sem local' end], ', ')::text,
             null::date, pt.id
      from public.patrimonio pt
      where pt.church_id = p_church and pt.is_active
        and ((pt.nfe_key is null and pt.nfe_file_path is null) or pt.acquisition_value is null or pt.physical_location is null);
  end if;

  if v_adm then
    -- Ministerios ativos sem lider
    return query
      select 'min_sem_lider'::text, 'igreja'::text, 'sem_prazo'::text, m.name, 'Sem lider'::text, null::date, m.id
      from public.ministries m
      where m.church_id = p_church and m.is_active
        and not exists (select 1 from public.ministry_members mm
                        where mm.ministry_id = m.id and mm.is_active and mm.role = 'lider');

    -- 2ou+ ativos sem lider
    return query
      select 'grupo_sem_lider'::text, 'igreja'::text, 'sem_prazo'::text, g.name, 'Sem lider'::text, null::date, g.id
      from public.small_groups g
      where g.church_id = p_church and g.is_active
        and not exists (select 1 from public.small_group_members sm
                        where sm.small_group_id = g.id and sm.role = 'leader');

    -- Membros ativos sem ministerio e sem 2ou+ (so vinculos de ministerios e grupos ativos desta igreja)
    return query
      select 'membro_sem_vinculo'::text, 'igreja'::text, 'sem_prazo'::text, me.full_name,
             'Sem ministerio e sem 2ou+'::text, null::date, me.id
      from public.members me
      where me.church_id = p_church and me.is_active
        and not exists (select 1 from public.ministry_members mm
                        join public.ministries mi on mi.id = mm.ministry_id
                        where mm.member_id = me.id and mm.is_active and mi.is_active and mi.church_id = p_church)
        and not exists (select 1 from public.small_group_members sm
                        join public.small_groups g on g.id = sm.small_group_id
                        where sm.member_id = me.id and g.is_active and g.church_id = p_church);

    -- Cultos dos ultimos 30 dias (antes de hoje) com algum campo numerico de presenca em branco.
    -- "Pessoas servindo" fica de fora, como no Dashboard.
    return query
      select 'culto_sem_presenca'::text, 'igreja'::text, 'vencido'::text, e.name,
             ('Culto de ' || to_char(e.event_date, 'DD/MM/YYYY') || ' sem presenca')::text, e.event_date, e.id
      from public.events e
      join public.event_types t on t.id = e.event_type_id and t.church_id = p_church and t.name ilike '%culto%'
      where e.church_id = p_church and e.is_active
        and e.event_date >= v_hoje - 30 and e.event_date < v_hoje
        and exists (
          select 1 from public.event_type_fields f
          where f.event_type_id = e.event_type_id and f.field_type = 'number' and f.is_active
            and f.field_key <> 'pessoas_servindo'
            and not exists (select 1 from public.event_field_values v
                            where v.event_id = e.id and v.field_id = f.id and v.value_number is not null));

    -- Eventos de hoje (qualquer tipo) com presenca ainda em branco
    return query
      select 'presenca_hoje'::text, 'igreja'::text, 'hoje'::text, e.name, 'Presenca de hoje pendente'::text, e.event_date, e.id
      from public.events e
      where e.church_id = p_church and e.is_active and e.event_date = v_hoje and e.event_type_id is not null
        and exists (
          select 1 from public.event_type_fields f
          where f.event_type_id = e.event_type_id and f.field_type = 'number' and f.is_active
            and f.field_key <> 'pessoas_servindo'
            and not exists (select 1 from public.event_field_values v
                            where v.event_id = e.id and v.field_id = f.id and v.value_number is not null));

    -- Integracoes: ultima rodada de cada job. Falha ou mais de 26 h sem rodar = vencido; aviso ou sem registro = sem prazo.
    return query
      select 'integracao'::text, 'sistema'::text,
             (case when l.status = 'error' or l.started_at < now() - interval '26 hours' then 'vencido' else 'sem_prazo' end)::text,
             j.nome::text,
             (case when l.started_at is null then 'Ainda nao ha registro de sincronizacao'
                   when l.status = 'error' then 'A ultima tentativa falhou'
                   when l.started_at < now() - interval '26 hours' then 'Sem atualizar ha mais de um dia'
                   else 'Sincronizou, mas com avisos' end)::text,
             (l.started_at at time zone 'America/Sao_Paulo')::date, null::uuid
      from (values ('events-sync', 'Calendario da igreja'), ('members-sync', 'Planilha de membros')) as j(job, nome)
      left join lateral (
        select r.status, r.started_at from public.cron_runs r where r.job = j.job order by r.started_at desc limit 1
      ) l on true
      where l.started_at is null or l.status in ('error', 'warning') or l.started_at < now() - interval '26 hours';

    -- Cadastros aguardando aprovacao (sem igreja e inativos). Sem nome nem e-mail.
    return query
      select 'cadastro_pendente'::text, 'acessos'::text,
             (case when pr.created_at::date >= v_hoje then 'hoje' else 'vencido' end)::text,
             'Cadastro aguardando aprovacao'::text,
             ('Recebido em ' || to_char(pr.created_at, 'DD/MM/YYYY'))::text, pr.created_at::date, pr.id
      from public.profiles pr
      where pr.church_id is null and not pr.is_active;
  end if;
end;
$$;

create or replace function public.pendencias_resumo(p_church uuid)
returns table (tipo text, grupo text, qtd_vencido integer, qtd_hoje integer, qtd_7d integer, qtd_sem_prazo integer, qtd integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_church is null or not public.is_church_member(p_church) then return; end if;
  return query
    select c.tipo, c.grupo,
           (count(b.*) filter (where b.faixa = 'vencido'))::integer,
           (count(b.*) filter (where b.faixa = 'hoje'))::integer,
           (count(b.*) filter (where b.faixa = 'prox7'))::integer,
           (count(b.*) filter (where b.faixa = 'sem_prazo'))::integer,
           (count(b.*))::integer
    from (values
      ('estoque_zerado','estoque'), ('estoque_baixo','estoque'), ('validade','estoque'), ('estoque_parado','estoque'),
      ('pat_manutencao','patrimonio'), ('pat_devolucao','patrimonio'), ('pat_proposta','patrimonio'), ('pat_regularizar','patrimonio'),
      ('min_sem_lider','igreja'), ('grupo_sem_lider','igreja'), ('membro_sem_vinculo','igreja'),
      ('culto_sem_presenca','igreja'), ('presenca_hoje','igreja'),
      ('integracao','sistema'), ('cadastro_pendente','acessos')
    ) as c(tipo, grupo)
    left join public.pendencias_base(p_church) b on b.tipo = c.tipo
    where (c.grupo in ('estoque', 'patrimonio') and public.is_church_operator(p_church))
       or (c.grupo in ('igreja', 'sistema', 'acessos') and public.is_church_admin(p_church))
    group by c.tipo, c.grupo
    order by c.grupo, c.tipo;
end;
$$;

create or replace function public.pendencias_itens(p_church uuid, p_tipo text)
returns table (tipo text, grupo text, faixa text, titulo text, detalhe text, data date, ref_id uuid)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  -- Lista fixa de tipos: valor fora dela e erro (nunca vira SQL)
  if p_tipo is null or p_tipo <> all (array[
    'estoque_zerado','estoque_baixo','validade','estoque_parado',
    'pat_manutencao','pat_devolucao','pat_proposta','pat_regularizar',
    'min_sem_lider','grupo_sem_lider','membro_sem_vinculo','culto_sem_presenca','presenca_hoje',
    'integracao','cadastro_pendente']) then
    raise exception 'tipo de pendencia invalido' using errcode = '22023';
  end if;
  if p_church is null or not public.is_church_member(p_church) then return; end if;
  return query
    select b.tipo, b.grupo, b.faixa, b.titulo, b.detalhe, b.data, b.ref_id
    from public.pendencias_base(p_church) b
    where b.tipo = p_tipo
    order by case b.faixa when 'vencido' then 1 when 'hoje' then 2 when 'prox7' then 3 else 4 end, b.data nulls last, b.titulo
    limit 200;
end;
$$;

revoke all on function public.pendencias_base(uuid) from public, anon, authenticated, service_role;
revoke all on function public.pendencias_resumo(uuid) from public, anon;
revoke all on function public.pendencias_itens(uuid, text) from public, anon;
grant execute on function public.pendencias_resumo(uuid) to authenticated;
grant execute on function public.pendencias_itens(uuid, text) to authenticated;
