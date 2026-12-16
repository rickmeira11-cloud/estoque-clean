-- Etapa 2: tabelas store_* (Poiema Store). O app lê tudo com sessão (cliente do servidor/navegador logado) ou com
-- service_role (página de login e actions); o proxy.ts redireciona quem não tem sessão para /login. Nenhum uso do anon.
-- store_banks tinha a política select_all (using true) para qualquer papel; vira leitura só para usuário logado,
-- que é como o Store lê (financeiro/contas e bancos).
--
-- ROLLBACK:
--   grant select on <cada tabela store_*> to anon;   -- eram 24 tabelas com SELECT (ver lista em pg_tables like 'store\_%')
--   drop policy if exists select_all on public.store_banks;
--   create policy select_all on public.store_banks for select using (true);

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'store\_%' loop
    execute format('revoke all on table public.%I from anon', t);
  end loop;
end $$;

drop policy if exists select_all on public.store_banks;
create policy select_all on public.store_banks for select to authenticated using (true);
