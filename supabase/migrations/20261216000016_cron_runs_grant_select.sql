-- Reconstruida do historico (versao original 20261216085155). Idempotente.
-- Rollback: revoke select on public.cron_runs from authenticated;
grant select on public.cron_runs to authenticated;
