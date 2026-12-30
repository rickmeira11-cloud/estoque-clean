-- Relatorios publicos por link secreto (etapa 2 de 5): as 4 funcoes de relatorio da v1.
-- Cada funcao devolve um jsonb so com AGREGADOS (contagens e somas). Nao devolve nome de pessoa, e-mail, telefone, observacao,
-- fornecedor, CNPJ, numero de serie, nome de produto/bem, nome de evento nem qualquer id de linha. Nenhum valor em reais.
--
--   relatorio_estoque_saldo(church)                    saldo por deposito e por categoria, produtos criticos/zerados
--   relatorio_estoque_movimentacoes(church, ini, fim)  movimentos por tipo, por dia e por deposito (padrao: mes corrente; max 366 dias)
--   relatorio_patrimonio_resumo(church)                bens ativos por categoria e por situacao (so quantidades)
--   relatorio_presenca_cultos(church, ini, fim)        adultos/criancas/servindo por culto + resumo (padrao: ultimos 90 dias; max 366 dias)
--
-- A igreja vem sempre do link, resolvida no servidor (relatorio_link_resolver): estas funcoes so rodam com service_role e
-- nunca recebem a igreja do navegador. "Servindo" nao informado (null) nao entra em media nem vira zero (criterio de 15/12/2026).
-- Filtros fora da lista (periodo invalido, maior que 366 dias) = erro 22023; igreja nula = 22023.
-- types: regenerar database.types.ts (4 funcoes novas).
--
-- ROLLBACK:
--   drop function if exists public.relatorio_presenca_cultos(uuid, date, date);
--   drop function if exists public.relatorio_patrimonio_resumo(uuid);
--   drop function if exists public.relatorio_estoque_movimentacoes(uuid, date, date);
--   drop function if exists public.relatorio_estoque_saldo(uuid);

create function public.relatorio_estoque_saldo(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  select jsonb_build_object(
    'totais', (select jsonb_build_object(
        'produtos', count(*),
        'unidades', coalesce(sum(p.quantity), 0),
        'criticos', count(*) filter (where p.quantity <= p.min_stock),
        'zerados',  count(*) filter (where p.quantity <= 0))
      from products p where p.church_id = p_church and p.is_active),
    'por_deposito', coalesce((select jsonb_agg(jsonb_build_object('deposito', d.deposito, 'produtos', d.produtos, 'unidades', d.unidades) order by d.unidades desc, d.deposito)
      from (select b.location_name as deposito, count(distinct b.product_id) as produtos, sum(b.location_quantity)::bigint as unidades
              from product_location_balance b where b.church_id = p_church group by b.location_name) d), '[]'::jsonb),
    'por_categoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', c.categoria, 'produtos', c.produtos, 'unidades', c.unidades) order by c.unidades desc, c.categoria)
      from (select coalesce(nullif(btrim(p.category), ''), 'Sem categoria') as categoria, count(*) as produtos, coalesce(sum(p.quantity), 0)::bigint as unidades
              from products p where p.church_id = p_church and p.is_active group by 1) c), '[]'::jsonb)
  ) into r;
  return r;
end $$;

create function public.relatorio_estoque_movimentacoes(p_church uuid, p_inicio date default null, p_fim date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ini date := coalesce(p_inicio, date_trunc('month', now())::date); fim date := coalesce(p_fim, now()::date); r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  if fim < ini or fim - ini > 366 then raise exception 'periodo invalido' using errcode = '22023'; end if;
  with m as (
    select sm.type, sm.quantity, sm.created_at::date as dia, sm.location_id
      from stock_movements sm
     where sm.church_id = p_church and sm.created_at::date between ini and fim and sm.type in ('in', 'out', 'transfer', 'adjustment'))
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', ini, 'fim', fim),
    'por_tipo', coalesce((select jsonb_agg(jsonb_build_object('tipo', t.type, 'movimentos', t.n, 'quantidade', t.q) order by t.type)
      from (select type, count(*) as n, sum(abs(quantity))::bigint as q from m group by type) t), '[]'::jsonb),
    'por_dia', coalesce((select jsonb_agg(jsonb_build_object('dia', d.dia, 'entradas', d.e, 'saidas', d.s) order by d.dia)
      from (select dia, coalesce(sum(quantity) filter (where type = 'in'), 0)::bigint as e, coalesce(sum(quantity) filter (where type = 'out'), 0)::bigint as s
              from m where type in ('in', 'out') group by dia) d), '[]'::jsonb),
    'por_deposito', coalesce((select jsonb_agg(jsonb_build_object('deposito', x.deposito, 'entradas', x.e, 'saidas', x.s) order by x.e + x.s desc, x.deposito)
      from (select coalesce(l.name, 'Sem depósito') as deposito,
                   coalesce(sum(m.quantity) filter (where m.type = 'in'), 0)::bigint as e, coalesce(sum(m.quantity) filter (where m.type = 'out'), 0)::bigint as s
              from m left join locations l on l.id = m.location_id and l.church_id = p_church
             where m.type in ('in', 'out') group by 1) x), '[]'::jsonb)
  ) into r;
  return r;
end $$;

create function public.relatorio_patrimonio_resumo(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  with b as (
    select coalesce(nullif(btrim(category), ''), 'Sem categoria') as categoria, status, greatest(coalesce(quantity, 1), 1) as qtd
      from patrimonio where church_id = p_church and is_active)
  select jsonb_build_object(
    'totais', (select jsonb_build_object('registros', count(*), 'unidades', coalesce(sum(qtd), 0)::bigint) from b),
    'por_categoria', coalesce((select jsonb_agg(jsonb_build_object('categoria', c.categoria, 'registros', c.n, 'unidades', c.q) order by c.q desc, c.categoria)
      from (select categoria, count(*) as n, sum(qtd)::bigint as q from b group by categoria) c), '[]'::jsonb),
    'por_situacao', coalesce((select jsonb_agg(jsonb_build_object('situacao', s.status, 'registros', s.n, 'unidades', s.q) order by s.q desc, s.status)
      from (select status, count(*) as n, sum(qtd)::bigint as q from b group by status) s), '[]'::jsonb)
  ) into r;
  return r;
end $$;

create function public.relatorio_presenca_cultos(p_church uuid, p_inicio date default null, p_fim date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare ini date := coalesce(p_inicio, now()::date - 90); fim date := coalesce(p_fim, now()::date); r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  if fim < ini or fim - ini > 366 then raise exception 'periodo invalido' using errcode = '22023'; end if;
  with tipos as (select id from event_types where church_id = p_church and name ilike '%culto%'),
  campos as (
    select f.id,
           case when f.field_key = 'pessoas_servindo' then 'servindo' when f.field_key like '%adult%' then 'adultos' when f.field_key like '%crian%' then 'criancas' end as papel
      from event_type_fields f where f.event_type_id in (select id from tipos) and f.field_type = 'number'),
  cultos as (
    select e.id, e.event_date as dia, e.event_time as hora,
           max(v.value_number) filter (where c.papel = 'adultos') as adultos,
           max(v.value_number) filter (where c.papel = 'criancas') as criancas,
           max(v.value_number) filter (where c.papel = 'servindo') as servindo
      from events e
      left join event_field_values v on v.event_id = e.id and v.field_id in (select id from campos where papel is not null)
      left join campos c on c.id = v.field_id
     where e.church_id = p_church and e.is_active and e.event_type_id in (select id from tipos) and e.event_date between ini and fim
     group by e.id, e.event_date, e.event_time),
  linhas as (
    select dia, hora, coalesce(adultos, 0)::int as adultos, coalesce(criancas, 0)::int as criancas, servindo::int as servindo,
           (coalesce(adultos, 0) + coalesce(criancas, 0))::int as total,
           case when hora is null then '' when extract(hour from hora) < 12 then 'manhã' when extract(hour from hora) < 18 then 'tarde' else 'noite' end as turno
      from cultos)
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', ini, 'fim', fim),
    'resumo', (select jsonb_build_object(
        'cultos', count(*),
        'media_adultos', coalesce(round(avg(adultos), 1), 0),
        'media_criancas', coalesce(round(avg(criancas), 1), 0),
        'total_congregacao', coalesce(sum(total), 0)::bigint,
        'cultos_com_servindo', count(servindo),
        'media_servindo', round(avg(servindo), 1))
      from linhas),
    'cultos', coalesce((select jsonb_agg(jsonb_build_object('dia', l.dia, 'turno', l.turno, 'adultos', l.adultos, 'criancas', l.criancas, 'servindo', l.servindo, 'total', l.total) order by l.dia, l.hora)
      from linhas l), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke all on function public.relatorio_estoque_saldo(uuid) from public, anon, authenticated;
revoke all on function public.relatorio_estoque_movimentacoes(uuid, date, date) from public, anon, authenticated;
revoke all on function public.relatorio_patrimonio_resumo(uuid) from public, anon, authenticated;
revoke all on function public.relatorio_presenca_cultos(uuid, date, date) from public, anon, authenticated;
grant execute on function public.relatorio_estoque_saldo(uuid) to service_role;
grant execute on function public.relatorio_estoque_movimentacoes(uuid, date, date) to service_role;
grant execute on function public.relatorio_patrimonio_resumo(uuid) to service_role;
grant execute on function public.relatorio_presenca_cultos(uuid, date, date) to service_role;
