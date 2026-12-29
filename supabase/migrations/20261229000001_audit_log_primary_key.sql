-- audit_log nao tinha chave primaria (aviso no_primary_key do advisor de performance).
-- Antes: 147 linhas, todas com id preenchido e distinto; default gen_random_uuid(). Nada insere id nulo.
-- Efeito nos tipos gerados: audit_log.id deixa de ser anulavel.
--
-- ROLLBACK:
--   alter table public.audit_log drop constraint audit_log_pkey;
--   alter table public.audit_log alter column id drop not null;
--   -- depois do rollback, regenere lib/supabase/database.types.ts.

alter table public.audit_log alter column id set not null;
alter table public.audit_log add constraint audit_log_pkey primary key (id);
