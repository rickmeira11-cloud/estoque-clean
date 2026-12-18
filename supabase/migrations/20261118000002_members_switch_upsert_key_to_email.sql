-- Reconstruida do historico (versao original 20261119150033). Idempotente.
-- Rollback: drop index if exists members_email_church; (recriar members_source_row_id_church se preciso)
alter table public.members alter column source_row_id drop not null;

drop index if exists members_source_row_id_church;

create unique index if not exists members_email_church
  on public.members (church_id, lower(email))
  where email is not null;
