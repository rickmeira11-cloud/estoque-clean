-- Painel "Integrações" para admins: última execução das sincronizações (calendário e planilha de membros).
-- cron_runs só é legível por super_admin; esta função devolve apenas job, status e horário
-- (sem error nem summary), e só para admin/super_admin ativos.
create or replace function public.integracoes_status()
returns table (job text, status text, started_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (r.job) r.job, r.status, r.started_at
  from public.cron_runs r
  where r.job in ('members-sync', 'events-sync')
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'super_admin') and p.is_active)
  order by r.job, r.started_at desc;
$$;

revoke all on function public.integracoes_status() from public, anon;
grant execute on function public.integracoes_status() to authenticated;
