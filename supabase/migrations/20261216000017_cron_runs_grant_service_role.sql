-- Reconstruida do historico (versao original 20261216090946). Idempotente.
-- Rollback: revoke select, insert, delete on public.cron_runs from service_role;
grant select, insert, delete on public.cron_runs to service_role;
grant usage, select on sequence public.cron_runs_id_seq to service_role;
