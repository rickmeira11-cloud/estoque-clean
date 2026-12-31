-- Relatorio publico "Igreja: 2ou+": passa a mostrar o NOME do 2ou+ (antes eram "2ou+ 1", "2ou+ 2"...), a pedido do usuario (30/12/2026).
-- Decisao consciente: o nome de um 2ou+ pode ser o de quem hospeda; quem recebe o link passa a ve-lo. Continua sem membro, telefone,
-- e-mail, endereco nem id. Quem nao quiser expor, simplesmente nao marca a area "2ou+" ao criar o link.
-- Nome vazio cai para "2ou+ N". Ordem: mais membros primeiro, depois nome.
--
-- rollback: recriar relatorio_igreja_grupos como na migration 20261230000005 (grupos numerados "2ou+ N").
-- types: sem-mudanca

create or replace function public.relatorio_igreja_grupos(p_church uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r jsonb;
begin
  if p_church is null then raise exception 'igreja obrigatoria' using errcode = '22023'; end if;
  with sg as (select id, name from small_groups where church_id = p_church and is_active),
  gm as (
    select x.small_group_id, x.member_id, x.role from small_group_members x join small_groups y on y.id = x.small_group_id where y.church_id = p_church),
  cont as (
    select sg.id, sg.name, count(distinct gm.member_id) as v from sg left join gm on gm.small_group_id = sg.id group by sg.id, sg.name),
  numerados as (
    select row_number() over (order by v desc, name, id) as n, coalesce(nullif(btrim(name), ''), null) as nome, v from cont)
  select jsonb_build_object(
    'totais', jsonb_build_object(
      'ativos', (select count(*) from sg),
      'membros_em_grupos', (select count(distinct gm.member_id) from gm join sg on sg.id = gm.small_group_id join members me on me.id = gm.member_id and me.is_active),
      'sem_lider', (select count(*) from sg where not exists (select 1 from gm where gm.small_group_id = sg.id and gm.role = 'leader')),
      'potencial_lideranca', (select count(*) from members me where me.church_id = p_church and me.is_active and me.wants_to_host_group = 'Sim'
                                and not exists (select 1 from gm where gm.member_id = me.id and gm.role = 'leader'))),
    'por_grupo', coalesce((select jsonb_agg(jsonb_build_object('nome', coalesce(nome, '2ou+ ' || n), 'valor', v) order by n) from numerados), '[]'::jsonb)
  ) into r;
  return r;
end $$;

revoke all on function public.relatorio_igreja_grupos(uuid) from public, anon, authenticated;
grant execute on function public.relatorio_igreja_grupos(uuid) to service_role;
