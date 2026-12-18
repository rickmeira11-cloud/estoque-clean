-- Central de pendencias: regra "sem local" e texto vazio.
--  * pat_sem_local: o bem so esta sem local se a localizacao fisica esta vazia E nao ha local cadastrado (location_id nulo).
--    Antes olhava so physical_location, entao bens com location_id preenchido apareciam como "sem local".
--  * String vazia (ou so espacos) conta como falta em nota fiscal (nfe_key e nfe_file_path) e em localizacao fisica,
--    igual ao que o Dashboard ja fazia. Valor de aquisicao continua so "nulo".
-- Redefine apenas pendencias_base (create or replace; resumo e itens nao mudam). NAO altera politicas nem tabelas.
--
-- ROLLBACK: reaplicar a definicao de pendencias_base da 20261217000023_pendencias_patrimonio_acentos.sql
-- (create or replace public.pendencias_base). Nada a desfazer em dados.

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
             (p.quantity || ' em estoque (mínimo ' || p.min_stock || ')')::text, null::date, p.id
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
      select 'estoque_parado'::text, 'estoque'::text, 'sem_prazo'::text, 'Estoque sem movimentação'::text,
             (case when x.ult is null then 'Nenhuma movimentação registrada'
                   else 'Última movimentação há ' || (v_hoje - (x.ult at time zone 'America/Sao_Paulo')::date) || ' dias' end)::text,
             null::date, null::uuid
      from (select max(m.created_at) as ult from public.stock_movements m where m.church_id = p_church) x
      where x.ult is null or (v_hoje - (x.ult at time zone 'America/Sao_Paulo')::date) >= 30;

    -- Patrimonio: proxima manutencao do bem (ultima manutencao registrada de cada bem ativo)
    return query
      select 'pat_manutencao'::text, 'patrimonio'::text,
             (case when u.next_maintenance_date < v_hoje then 'vencido'
                   when u.next_maintenance_date = v_hoje then 'hoje'
                   else 'prox7' end)::text,
             u.name, ('Manutenção prevista para ' || to_char(u.next_maintenance_date, 'DD/MM/YYYY'))::text,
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
             u.name, ('Devolução prevista para ' || to_char(u.expected_return_date, 'DD/MM/YYYY'))::text,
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

    -- Patrimonio: bens a regularizar, um tipo por pendencia (um bem pode aparecer em mais de um)
    return query
      select 'pat_sem_nf'::text, 'patrimonio'::text, 'sem_prazo'::text, pt.name, null::text, null::date, pt.id
      from public.patrimonio pt
      where pt.church_id = p_church and pt.is_active
        and coalesce(btrim(pt.nfe_key), '') = '' and coalesce(btrim(pt.nfe_file_path), '') = '';

    return query
      select 'pat_sem_valor'::text, 'patrimonio'::text, 'sem_prazo'::text, pt.name, null::text, null::date, pt.id
      from public.patrimonio pt
      where pt.church_id = p_church and pt.is_active and pt.acquisition_value is null;

    return query
      select 'pat_sem_local'::text, 'patrimonio'::text, 'sem_prazo'::text, pt.name, null::text, null::date, pt.id
      from public.patrimonio pt
      where pt.church_id = p_church and pt.is_active
        and coalesce(btrim(pt.physical_location), '') = '' and pt.location_id is null;
  end if;

  if v_adm then
    -- Ministerios ativos sem lider
    return query
      select 'min_sem_lider'::text, 'igreja'::text, 'sem_prazo'::text, m.name, 'Sem líder'::text, null::date, m.id
      from public.ministries m
      where m.church_id = p_church and m.is_active
        and not exists (select 1 from public.ministry_members mm
                        where mm.ministry_id = m.id and mm.is_active and mm.role = 'lider');

    -- 2ou+ ativos sem lider
    return query
      select 'grupo_sem_lider'::text, 'igreja'::text, 'sem_prazo'::text, g.name, 'Sem líder'::text, null::date, g.id
      from public.small_groups g
      where g.church_id = p_church and g.is_active
        and not exists (select 1 from public.small_group_members sm
                        where sm.small_group_id = g.id and sm.role = 'leader');

    -- Membros ativos sem ministerio e sem 2ou+ (so vinculos de ministerios e grupos ativos desta igreja)
    return query
      select 'membro_sem_vinculo'::text, 'igreja'::text, 'sem_prazo'::text, me.full_name,
             'Sem ministério e sem 2ou+'::text, null::date, me.id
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
             ('Culto de ' || to_char(e.event_date, 'DD/MM/YYYY') || ' sem presença')::text, e.event_date, e.id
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
      select 'presenca_hoje'::text, 'igreja'::text, 'hoje'::text, e.name, 'Presença de hoje pendente'::text, e.event_date, e.id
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
             (case when l.started_at is null then 'Ainda não há registro de sincronização'
                   when l.status = 'error' then 'A última tentativa falhou'
                   when l.started_at < now() - interval '26 hours' then 'Sem atualizar há mais de um dia'
                   else 'Sincronizou, mas com avisos' end)::text,
             (l.started_at at time zone 'America/Sao_Paulo')::date, null::uuid
      from (values ('events-sync', 'Calendário da igreja'), ('members-sync', 'Planilha de membros')) as j(job, nome)
      left join lateral (
        select r.status, r.started_at from public.cron_runs r where r.job = j.job order by r.started_at desc limit 1
      ) l on true
      where l.started_at is null or l.status in ('error', 'warning') or l.started_at < now() - interval '26 hours';

    -- Cadastros aguardando aprovacao (sem igreja e inativos). Sem nome nem e-mail.
    return query
      select 'cadastro_pendente'::text, 'acessos'::text,
             (case when pr.created_at::date >= v_hoje then 'hoje' else 'vencido' end)::text,
             'Cadastro aguardando aprovação'::text,
             ('Recebido em ' || to_char(pr.created_at, 'DD/MM/YYYY'))::text, pr.created_at::date, pr.id
      from public.profiles pr
      where pr.church_id is null and not pr.is_active;
  end if;
end;
$$;

revoke all on function public.pendencias_base(uuid) from public, anon, authenticated, service_role;
