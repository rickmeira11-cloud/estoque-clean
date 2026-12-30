-- Relatorios publicos por link secreto (etapa 3 de 5): o resolver passa a aceitar a chamada 'indice'.
-- A pagina publica precisa saber, ao abrir, quais relatorios o link libera. 'indice' valida o link (existe, nao revogado,
-- nao expirado, limites por IP e por link) e conta como acesso, mas nao exige que o relatorio esteja no escopo; nao devolve dado
-- nenhum de relatorio. Qualquer outro valor continua exigindo que esteja no escopo do link. Assinatura e retorno nao mudam.
-- O check de relatorio_links_acessos passa a aceitar tambem 'indice' (o teste pegou: sem isso o registro do acesso falharia).
-- types: sem-mudanca
--
-- ROLLBACK: recriar a funcao com o corpo da migration 20261230000002_relatorio_links.sql (condicao: and p_relatorio = any (l.escopo)) e
--   delete from public.relatorio_links_acessos where relatorio = 'indice';
--   alter table public.relatorio_links_acessos drop constraint relatorio_links_acessos_relatorio_check;
--   alter table public.relatorio_links_acessos add constraint relatorio_links_acessos_relatorio_check
--     check (relatorio = any (array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos']));

alter table public.relatorio_links_acessos drop constraint relatorio_links_acessos_relatorio_check;
alter table public.relatorio_links_acessos add constraint relatorio_links_acessos_relatorio_check
  check (relatorio = any (array['estoque_saldo','estoque_movimentacoes','patrimonio_resumo','presenca_cultos','indice']));

create or replace function public.relatorio_link_resolver(p_hash bytea, p_ip_hash text, p_relatorio text)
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
      where l.token_hash = p_hash and l.revoked_at is null and l.expires_at > v_agora and (p_relatorio = 'indice' or p_relatorio = any (l.escopo));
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
