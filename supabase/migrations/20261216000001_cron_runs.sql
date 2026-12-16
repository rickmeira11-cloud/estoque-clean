-- Histórico de execução dos crons (members/sync, events/sync, whatsapp).
-- Escrita só pelo servidor (service_role, que ignora RLS). Leitura só por super_admin ativo.
-- O alerta de estoque já falhou em silêncio uma vez; isto torna a falha visível na área Sistema.
create table if not exists public.cron_runs (
  id            bigint generated always as identity primary key,
  job           text        not null check (job in ('members-sync', 'events-sync', 'stock-alert')),
  trigger       text        not null check (trigger in ('cron', 'manual')),
  status        text        not null check (status in ('ok', 'warning', 'error')),
  http_status   int,
  started_at    timestamptz not null,
  finished_at   timestamptz not null default now(),
  summary       jsonb,       -- contadores do resultado (sem dados pessoais)
  error         text
);

create index if not exists cron_runs_job_started_idx on public.cron_runs (job, started_at desc);

alter table public.cron_runs enable row level security;

drop policy if exists cron_runs_select on public.cron_runs;
create policy cron_runs_select on public.cron_runs for select to authenticated
  using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'super_admin' and p.is_active)
  );
-- sem políticas de insert/update/delete: nenhum usuário grava; só o service_role.

-- a RLS filtra; sem o GRANT nem o super_admin leria
grant select on public.cron_runs to authenticated;

-- o servidor grava com service_role, que nao recebe grant automatico em tabelas novas
grant select, insert, delete on public.cron_runs to service_role;
grant usage, select on sequence public.cron_runs_id_seq to service_role;
