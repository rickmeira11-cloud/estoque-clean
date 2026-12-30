-- Relatorios publicos por link secreto (extensao): 4 relatorios da Igreja, SO COM NUMEROS.
-- Cada funcao devolve um jsonb de agregados. Nunca devolve nome de membro, telefone, e-mail, endereco, data de nascimento, nome de conjuge,
-- texto livre (filhos, atas), nome de batizado, nome de grupo 2ou+ (pode ser nome de anfitriao) nem qualquer id de linha.
--
--   relatorio_igreja_membros(church)          ativos/inativos, cobertura (ministerio e 2ou+), comunicacao, faixa etaria, bairro, crescimento (12 meses)
--   relatorio_igreja_ministerios(church)      membros por ministerio, ministerios sem lider e vazios
--   relatorio_igreja_grupos(church)           membros por 2ou+ (grupos numerados, sem nome), sem lider, potencial de lideranca
--   relatorio_igreja_eventos(church, ini, fim) eventos por tipo e total de batizados no periodo (padrao: mes corrente; max 366 dias)
--
-- Grupos pequenos: _relatorio_agrupar junta em "Outros" toda categoria com menos de 5 pessoas (bairro, faixa etaria, ministerio). Se o
-- "Outros" ainda tiver menos de 5, absorve a menor categoria seguinte, ate chegar a 5 ou acabarem as categorias. Assim nenhuma contagem
-- pequena aparece sozinha (um bairro com 1 membro, um ministerio com 2 pessoas).
-- Os criterios espelham as telas internas (lib/relatorios/igreja.ts, igreja-eventos.ts) para os numeros baterem.
--
-- Tambem amplia o escopo permitido do link (relatorio_links.escopo e relatorio_links_acessos.relatorio) de 4 para 8 relatorios.
-- types: regenerar database.types.ts (4 funcoes novas; o helper _relatorio_agrupar tambem aparece).
--
-- ROLLBACK:
--   delete from public.relatorio_links_acessos where relatorio like 'igreja\_%';
--   update public.relatorio_links set escopo = array(select e from unnest(escopo) e where e not like 'igreja\_%');
--   delete from public.relatorio_links where cardinality(escopo) = 0;
--   alter table public.relatorio_links drop constraint relatorio_links_escopo_check;
--   alter table public.relatorio_links add constraint relatorio_links_escopo_check check (cardinality(escopo) between 1 and 4
--     and escopo <@ array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos']::text[]);
--   alter table public.relatorio_links_acessos drop constraint relatorio_links_acessos_relatorio_check;
--   alter table public.relatorio_links_acessos add constraint relatorio_links_acessos_relatorio_check
--     check (relatorio = any (array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos','indice']));
--   drop function if exists public.relatorio_igreja_eventos(uuid, date, date);
--   drop function if exists public.relatorio_igreja_grupos(uuid);
--   drop function if exists public.relatorio_igreja_ministerios(uuid);
--   drop function if exists public.relatorio_igreja_membros(uuid);
--   drop function if exists public._relatorio_agrupar(text[], bigint[], integer, text);

alter table public.relatorio_links drop constraint relatorio_links_escopo_check;
alter table public.relatorio_links add constraint relatorio_links_escopo_check check (
  cardinality(escopo) between 1 and 8
  and escopo <@ array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos',
                      'igreja_membros','igreja_ministerios','igreja_grupos','igreja_eventos']::text[]);

alter table public.relatorio_links_acessos drop constraint relatorio_links_acessos_relatorio_check;
alter table public.relatorio_links_acessos add constraint relatorio_links_acessos_relatorio_check
  check (relatorio = any (array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos',
                                'igreja_membros','igreja_ministerios','igreja_grupos','igreja_eventos','indice']));

-- Junta categorias pequenas em "Outros". Entrada: nomes e valores em arrays paralelos, na ordem desejada de saida.
-- Categorias com valor 0 ficam como estao (nao identificam ninguem). Saida: [{"nome":..., "valor":...}, ...] com "Outros" por ultimo.
create function public._relatorio_agrupar(p_nomes text[], p_valores bigint[], p_min integer default 5, p_outros text default 'Outros')
returns jsonb language plpgsql immutable set search_path = public, pg_temp as $$
declare
  n      integer := coalesce(array_length(p_nomes, 1), 0);
  manter boolean[];
  soma   bigint := 0;
  i      integer;
  menor  integer;
  r      jsonb := '[]'::jsonb;
begin
  if n <> coalesce(array_length(p_valores, 1), 0) then raise exception 'arrays de tamanhos diferentes' using errcode = '22023'; end if;
  if p_min is null or p_min < 1 then raise exception 'minimo invalido' using errcode = '22023'; end if;
  if n = 0 then return r; end if;
  manter := array_fill(true, array[n]);
  for i in 1..n loop
    if coalesce(p_valores[i], 0) between 1 and p_min - 1 then manter[i] := false; soma := soma + p_valores[i]; end if;
  end loop;
  while soma > 0 and soma < p_min loop
    menor := null;
    for i in 1..n loop
      if manter[i] and coalesce(p_valores[i], 0) > 0 and (menor is null or p_valores[i] < p_valores[menor]) then menor := i; end if;
    end loop;
    exit when menor is null;
    manter[menor] := false;
    soma := soma + p_valores[menor];
  end loop;
  for i in 1..n loop
    if manter[i] then r := r || jsonb_build_array(jsonb_build_object('nome', coalesce(p_nomes[i], '—'), 'valor', coalesce(p_valores[i], 0))); end if;
  end loop;
  if soma > 0 then r := r || jsonb_build_array(jsonb_build_object('nome', p_outros, 'valor', soma)); end if;
  return r;
end $$;

create function public.relatorio_igreja_membros(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  with m as (
    select id, is_active, neighborhood, birth_date, submitted_at, accepts_communication
      from members where church_id = p_church),
  ativos as (select * from m where is_active),
  em_min as (
    select distinct mm.member_id from ministry_members mm join ministries mi on mi.id = mm.ministry_id
     where mi.church_id = p_church and mm.is_active),
  em_grp as (
    select distinct g.member_id from small_group_members g join small_groups sg on sg.id = g.small_group_id
     where sg.church_id = p_church),
  cob as (
    select a.id, (a.id in (select member_id from em_min)) as min, (a.id in (select member_id from em_grp)) as grp from ativos a),
  idade as (
    select case when birth_date is null or birth_date > hoje then null else date_part('year', age(hoje, birth_date))::int end as anos from ativos),
  faixas as (
    select f.ordem, f.nome, count(i.anos) filter (where i.anos between f.de and f.ate) as v
      from (values (1, '0-12', 0, 12), (2, '13-17', 13, 17), (3, '18-25', 18, 25), (4, '26-40', 26, 40), (5, '41-60', 41, 60), (6, '60+', 61, 200)) as f(ordem, nome, de, ate)
      cross join idade i group by f.ordem, f.nome
    union all
    select f.ordem, f.nome, 0 from (values (1, '0-12'), (2, '13-17'), (3, '18-25'), (4, '26-40'), (5, '41-60'), (6, '60+')) as f(ordem, nome)
      where not exists (select 1 from idade)),
  bairros as (
    select coalesce(nullif(initcap(lower(btrim(neighborhood))), ''), 'Não informado') as nome, count(*) as v from ativos group by 1),
  meses as (select to_char(d, 'YYYY-MM') as mes from generate_series(date_trunc('month', hoje) - interval '11 months', date_trunc('month', hoje), interval '1 month') d)
  select jsonb_build_object(
    'totais', jsonb_build_object(
      'ativos', (select count(*) from ativos),
      'inativos', (select count(*) from m where not is_active),
      'sem_ministerio', (select count(*) from cob where not min),
      'sem_grupo', (select count(*) from cob where not grp),
      'sem_data_nascimento', (select count(*) from idade where anos is null)),
    'cobertura', jsonb_build_array(
      jsonb_build_object('nome', 'Ministério e 2ou+', 'valor', (select count(*) from cob where min and grp)),
      jsonb_build_object('nome', 'Só ministério',     'valor', (select count(*) from cob where min and not grp)),
      jsonb_build_object('nome', 'Só 2ou+',           'valor', (select count(*) from cob where grp and not min)),
      jsonb_build_object('nome', 'Nenhum dos dois',   'valor', (select count(*) from cob where not min and not grp))),
    'comunicacao', jsonb_build_array(
      jsonb_build_object('nome', 'Aceita',          'valor', (select count(*) from ativos where accepts_communication is true)),
      jsonb_build_object('nome', 'Não aceita',      'valor', (select count(*) from ativos where accepts_communication is false)),
      jsonb_build_object('nome', 'Sem informação',  'valor', (select count(*) from ativos where accepts_communication is null))),
    'por_faixa_etaria', public._relatorio_agrupar(
      (select array_agg(nome order by ordem) from faixas), (select array_agg(v order by ordem) from faixas), 5, 'Outras faixas'),
    'por_bairro', public._relatorio_agrupar(
      (select array_agg(nome order by v desc, nome) from bairros), (select array_agg(v order by v desc, nome) from bairros), 5, 'Outros bairros'),
    'crescimento', (select jsonb_agg(jsonb_build_object('mes', s.mes, 'novos', (
        select count(*) from m where m.submitted_at is not null and to_char(m.submitted_at at time zone 'America/Sao_Paulo', 'YYYY-MM') = s.mes)) order by s.mes)
      from meses s)
  ) into r;
  return r;
end $$;

create function public.relatorio_igreja_ministerios(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  with mi as (select id from ministries where church_id = p_church and is_active),
  mm as (
    select x.ministry_id, x.member_id, x.role from ministry_members x join ministries y on y.id = x.ministry_id
     where y.church_id = p_church and x.is_active),
  cont as (
    select mi2.id, mi2.name, count(distinct mm.member_id) as v
      from ministries mi2 left join mm on mm.ministry_id = mi2.id
     where mi2.church_id = p_church and mi2.is_active group by mi2.id, mi2.name)
  select jsonb_build_object(
    'totais', jsonb_build_object(
      'ativos', (select count(*) from mi),
      'com_membros', (select count(*) from cont where v > 0),
      'vazios', (select count(*) from cont where v = 0),
      'sem_lider', (select count(*) from mi where not exists (select 1 from mm where mm.ministry_id = mi.id and mm.role = 'lider')),
      'membros_servindo', (select count(distinct mm.member_id) from mm join members me on me.id = mm.member_id and me.is_active)),
    'por_ministerio', public._relatorio_agrupar(
      (select array_agg(name order by v desc, name) from cont where v > 0), (select array_agg(v order by v desc, name) from cont where v > 0), 5, 'Outros ministérios')
  ) into r;
  return r;
end $$;

create function public.relatorio_igreja_grupos(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  with sg as (select id from small_groups where church_id = p_church and is_active),
  gm as (
    select x.small_group_id, x.member_id, x.role from small_group_members x join small_groups y on y.id = x.small_group_id where y.church_id = p_church),
  cont as (
    select sg.id, count(distinct gm.member_id) as v from sg left join gm on gm.small_group_id = sg.id group by sg.id),
  numerados as (select row_number() over (order by v desc, id) as n, v from cont)
  select jsonb_build_object(
    'totais', jsonb_build_object(
      'ativos', (select count(*) from sg),
      'membros_em_grupos', (select count(distinct gm.member_id) from gm join sg on sg.id = gm.small_group_id join members me on me.id = gm.member_id and me.is_active),
      'sem_lider', (select count(*) from sg where not exists (select 1 from gm where gm.small_group_id = sg.id and gm.role = 'leader')),
      'potencial_lideranca', (select count(*) from members me where me.church_id = p_church and me.is_active and me.wants_to_host_group = 'Sim'
                                and not exists (select 1 from gm where gm.member_id = me.id and gm.role = 'leader'))),
    'por_grupo', coalesce((select jsonb_agg(jsonb_build_object('nome', '2ou+ ' || n, 'valor', v) order by n) from numerados), '[]'::jsonb)
  ) into r;
  return r;
end $$;

create function public.relatorio_igreja_eventos(p_church uuid, p_inicio date default null, p_fim date default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  ini date; fim date; r jsonb;
  tipo_bat uuid; campo_bat uuid; batizados bigint;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  ini := coalesce(p_inicio, date_trunc('month', hoje)::date);
  fim := coalesce(p_fim, hoje);
  if fim < ini or fim - ini > 366 then raise exception 'periodo invalido' using errcode = '22023'; end if;

  select id into tipo_bat from event_types where church_id = p_church and name ilike '%batismo%' order by created_at, id limit 1;
  if tipo_bat is not null then
    select id into campo_bat from event_type_fields f where f.event_type_id = tipo_bat and f.field_type = 'number'
      order by (f.field_key like '%batism%' or f.field_key like '%quantidade%') desc, f.sort_order, f.created_at, f.id limit 1;
  end if;
  if tipo_bat is not null and campo_bat is not null then
    select coalesce(sum(v.value_number), 0)::bigint into batizados
      from events e left join event_field_values v on v.event_id = e.id and v.field_id = campo_bat
     where e.church_id = p_church and e.is_active and e.event_type_id = tipo_bat and e.event_date between ini and fim;
  end if;

  with ev as (
    select coalesce(t.name, 'Sem tipo') as tipo from events e left join event_types t on t.id = e.event_type_id
     where e.church_id = p_church and e.is_active and e.event_date between ini and fim),
  por_tipo as (select tipo, count(*) as v from ev group by tipo)
  select jsonb_build_object(
    'periodo', jsonb_build_object('inicio', ini, 'fim', fim),
    'totais', jsonb_build_object('eventos', (select count(*) from ev), 'batizados', batizados),
    'por_tipo', coalesce((select jsonb_agg(jsonb_build_object('nome', tipo, 'valor', v) order by v desc, tipo) from por_tipo), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke all on function public._relatorio_agrupar(text[], bigint[], integer, text) from public, anon, authenticated;
revoke all on function public.relatorio_igreja_membros(uuid) from public, anon, authenticated;
revoke all on function public.relatorio_igreja_ministerios(uuid) from public, anon, authenticated;
revoke all on function public.relatorio_igreja_grupos(uuid) from public, anon, authenticated;
revoke all on function public.relatorio_igreja_eventos(uuid, date, date) from public, anon, authenticated;
grant execute on function public._relatorio_agrupar(text[], bigint[], integer, text) to service_role;
grant execute on function public.relatorio_igreja_membros(uuid) to service_role;
grant execute on function public.relatorio_igreja_ministerios(uuid) to service_role;
grant execute on function public.relatorio_igreja_grupos(uuid) to service_role;
grant execute on function public.relatorio_igreja_eventos(uuid, date, date) to service_role;
