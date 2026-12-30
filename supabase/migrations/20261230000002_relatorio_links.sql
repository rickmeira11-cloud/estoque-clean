-- Relatorios publicos por link secreto (etapa 1 de 5): tabelas, permissoes e funcoes de gestao/resolucao do link.
-- Nada aqui devolve dado de relatorio: so cria o link, revoga, renova e resolve token -> igreja (com limite de tentativas e registro de acesso).
--
-- Regras:
--  * O token (32 bytes aleatorios) e gerado e hasheado (sha256) no servidor Next; o banco so recebe o hash. O token nunca e gravado.
--  * Escopo fechado: so os 4 relatorios da v1 (check). Validade 1..90 dias; renovar conta 90 dias a partir da renovacao.
--  * anon e authenticated nao executam nenhuma funcao nova. Admin da igreja e super_admin so leem (SELECT por coluna, sem token_hash).
--    Toda escrita passa pelas funcoes, chamadas so pelo servidor com service_role (a chave nunca vai ao navegador).
--  * Falha de qualquer motivo (inexistente, expirado, revogado, fora do escopo, malformado, limite) = zero linhas, sem distinguir.
--  * relatorio_links_acessos guarda link, igreja, instante, qual relatorio (so a chave) e o hash do prefixo do IP; sem IP completo, sem filtros.
-- types: regenerar database.types.ts (tabelas e funcoes novas).
--
-- ROLLBACK:
--   drop function if exists public.relatorio_link_resolver(bytea, text, text);
--   drop function if exists public.relatorio_link_renovar(uuid, integer, uuid);
--   drop function if exists public.relatorio_link_revogar(uuid, uuid);
--   drop function if exists public.relatorio_link_criar(uuid, text, text[], integer, bytea, uuid);
--   drop function if exists public._relatorio_pode_gerir(uuid, uuid);
--   drop table if exists public.relatorio_links_tentativas;
--   drop table if exists public.relatorio_links_acessos;
--   drop table if exists public.relatorio_links;

create table public.relatorio_links (
  id             uuid primary key default gen_random_uuid(),
  church_id      uuid not null references public.churches(id) on delete cascade,
  nome           text not null check (char_length(btrim(nome)) between 1 and 80),
  escopo         text[] not null check (
                   cardinality(escopo) between 1 and 4
                   and escopo <@ array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos']::text[]),
  token_hash     bytea not null unique check (octet_length(token_hash) = 32),
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null,
  renovado_em    timestamptz,
  revoked_at     timestamptz,
  revoked_by     uuid references public.profiles(id) on delete set null,
  acessos        bigint not null default 0,
  last_access_at timestamptz,
  check (expires_at > created_at and expires_at <= coalesce(renovado_em, created_at) + interval '90 days')
);
create index relatorio_links_church_idx on public.relatorio_links (church_id);
create index relatorio_links_created_by_idx on public.relatorio_links (created_by);
create index relatorio_links_revoked_by_idx on public.relatorio_links (revoked_by);

create table public.relatorio_links_acessos (
  id          bigint generated always as identity primary key,
  link_id     uuid not null references public.relatorio_links(id) on delete cascade,
  church_id   uuid not null references public.churches(id) on delete cascade,
  acessado_em timestamptz not null default now(),
  relatorio   text not null check (relatorio in ('estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos')),
  ip_hash     text
);
create index relatorio_links_acessos_link_idx on public.relatorio_links_acessos (link_id, acessado_em desc);
create index relatorio_links_acessos_church_idx on public.relatorio_links_acessos (church_id);

-- Contadores do limite de tentativas (por IP e por link), por minuto. Sem policy: so as funcoes (donas da tabela) mexem.
create table public.relatorio_links_tentativas (
  chave  text not null,
  janela timestamptz not null,
  total  integer not null default 0,
  falhas integer not null default 0,
  primary key (chave, janela)
);

alter table public.relatorio_links           enable row level security;
alter table public.relatorio_links_acessos   enable row level security;
alter table public.relatorio_links_tentativas enable row level security;

revoke all on public.relatorio_links, public.relatorio_links_acessos, public.relatorio_links_tentativas from public, anon, authenticated;
grant select (id, church_id, nome, escopo, created_by, created_at, expires_at, renovado_em, revoked_at, revoked_by, acessos, last_access_at)
  on public.relatorio_links to authenticated;
grant select on public.relatorio_links_acessos to authenticated;
grant all on public.relatorio_links, public.relatorio_links_acessos, public.relatorio_links_tentativas to service_role;

create policy relatorio_links_select on public.relatorio_links for select to authenticated
  using (public.is_church_admin(church_id) or (select public.get_my_role()) = 'super_admin');
create policy relatorio_links_acessos_select on public.relatorio_links_acessos for select to authenticated
  using (public.is_church_admin(church_id) or (select public.get_my_role()) = 'super_admin');

-- Quem pode gerir links da igreja: admin ativo com vinculo ativo, ou super_admin ativo. Recebe o usuario como parametro
-- porque quem chama e o servidor (service_role), que ja autenticou a sessao e repassa o id.
create function public._relatorio_pode_gerir(p_user uuid, p_church uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user and p.is_active
      and (p.role = 'super_admin'
           or (p.role = 'admin' and exists (
                 select 1 from public.user_churches uc
                 where uc.user_id = p.id and uc.church_id = p_church and uc.is_active)))
  );
$$;

create function public.relatorio_link_criar(p_church uuid, p_nome text, p_escopo text[], p_dias integer, p_hash bytea, p_user uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_ativos integer;
begin
  if p_church is null or p_user is null or not public._relatorio_pode_gerir(p_user, p_church) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_dias is null or p_dias < 1 or p_dias > 90 then
    raise exception 'validade invalida' using errcode = '22023';
  end if;
  select count(*) into v_ativos from public.relatorio_links l
    where l.church_id = p_church and l.revoked_at is null and l.expires_at > now();
  if v_ativos >= 25 then
    raise exception 'limite de links ativos' using errcode = '54000';
  end if;
  insert into public.relatorio_links (church_id, nome, escopo, token_hash, created_by, expires_at)
  values (p_church, btrim(p_nome), p_escopo, p_hash, p_user, now() + make_interval(days => p_dias))
  returning id into v_id;
  return v_id;
end $$;

create function public.relatorio_link_revogar(p_id uuid, p_user uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_church uuid; v_n integer;
begin
  select l.church_id into v_church from public.relatorio_links l where l.id = p_id;
  if v_church is null or p_user is null or not public._relatorio_pode_gerir(p_user, v_church) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  update public.relatorio_links set revoked_at = now(), revoked_by = p_user where id = p_id and revoked_at is null;
  get diagnostics v_n = row_count;
  return v_n > 0;
end $$;

create function public.relatorio_link_renovar(p_id uuid, p_dias integer, p_user uuid)
returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare v_church uuid; v_novo timestamptz;
begin
  select l.church_id into v_church from public.relatorio_links l where l.id = p_id;
  if v_church is null or p_user is null or not public._relatorio_pode_gerir(p_user, v_church) then
    raise exception 'sem permissao' using errcode = '42501';
  end if;
  if p_dias is null or p_dias < 1 or p_dias > 90 then
    raise exception 'validade invalida' using errcode = '22023';
  end if;
  update public.relatorio_links set renovado_em = now(), expires_at = now() + make_interval(days => p_dias)
    where id = p_id and revoked_at is null
    returning expires_at into v_novo;
  return v_novo;  -- null quando o link ja foi revogado
end $$;

-- Token (hash) -> igreja. Sempre a mesma resposta quando nao libera: zero linhas.
-- Limites: por IP 120 consultas/min e 10 falhas/10 min; por link 600 consultas/min. Cada liberacao registra o acesso.
create function public.relatorio_link_resolver(p_hash bytea, p_ip_hash text, p_relatorio text)
returns table (o_link_id uuid, o_church_id uuid)
language plpgsql security definer set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_ip     text := 'ip:' || case when p_ip_hash ~ '^[0-9a-f]{64}$' then p_ip_hash else 'sem-ip' end;
  v_agora  timestamptz := now();
  v_minuto timestamptz := date_trunc('minute', now());
  v_link   public.relatorio_links%rowtype;
  v_total  integer;
  v_falhas integer;
begin
  if random() < 0.02 then
    delete from public.relatorio_links_tentativas where janela < v_agora - interval '1 day';
  end if;

  insert into public.relatorio_links_tentativas (chave, janela, total) values (v_ip, v_minuto, 1)
    on conflict (chave, janela) do update set total = public.relatorio_links_tentativas.total + 1
    returning total into v_total;
  select coalesce(sum(t.falhas), 0) into v_falhas from public.relatorio_links_tentativas t
    where t.chave = v_ip and t.janela > v_agora - interval '10 minutes';
  if v_total > 120 or v_falhas >= 10 then return; end if;

  if p_hash is not null and octet_length(p_hash) = 32 and p_relatorio is not null then
    select * into v_link from public.relatorio_links l
      where l.token_hash = p_hash and l.revoked_at is null and l.expires_at > v_agora and p_relatorio = any (l.escopo);
  end if;
  if v_link.id is null then
    update public.relatorio_links_tentativas set falhas = falhas + 1 where chave = v_ip and janela = v_minuto;
    return;
  end if;

  insert into public.relatorio_links_tentativas (chave, janela, total) values ('tk:' || v_link.id, v_minuto, 1)
    on conflict (chave, janela) do update set total = public.relatorio_links_tentativas.total + 1
    returning total into v_total;
  if v_total > 600 then return; end if;

  update public.relatorio_links set acessos = acessos + 1, last_access_at = v_agora where id = v_link.id;
  insert into public.relatorio_links_acessos (link_id, church_id, relatorio, ip_hash)
    values (v_link.id, v_link.church_id, p_relatorio, case when p_ip_hash ~ '^[0-9a-f]{64}$' then p_ip_hash end);
  return query select v_link.id, v_link.church_id;
end $$;

revoke all on function public._relatorio_pode_gerir(uuid, uuid) from public, anon, authenticated;
revoke all on function public.relatorio_link_criar(uuid, text, text[], integer, bytea, uuid) from public, anon, authenticated;
revoke all on function public.relatorio_link_revogar(uuid, uuid) from public, anon, authenticated;
revoke all on function public.relatorio_link_renovar(uuid, integer, uuid) from public, anon, authenticated;
revoke all on function public.relatorio_link_resolver(bytea, text, text) from public, anon, authenticated;
grant execute on function public._relatorio_pode_gerir(uuid, uuid) to service_role;
grant execute on function public.relatorio_link_criar(uuid, text, text[], integer, bytea, uuid) to service_role;
grant execute on function public.relatorio_link_revogar(uuid, uuid) to service_role;
grant execute on function public.relatorio_link_renovar(uuid, integer, uuid) to service_role;
grant execute on function public.relatorio_link_resolver(bytea, text, text) to service_role;
