-- Reconstruida do historico (versao original 20261119161359). Idempotente.
-- Troca o indice de expressao por constraint simples (email e gravado em minusculas pelo sync).
-- Rollback: alter table public.members drop constraint if exists members_email_church;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'members_email_church' and conrelid = 'public.members'::regclass
  ) then
    drop index if exists public.members_email_church;
    alter table public.members add constraint members_email_church unique (church_id, email);
  end if;
end $$;
