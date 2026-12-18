-- Gestao de membros no app (Migration 26).
--  1. members.app_locked_fields: nomes dos campos editados no app que o sync da planilha NAO pode sobrescrever.
--  2. CHECK (email = lower(btrim(email))): e-mail sempre normalizado. O indice UNIQUE (church_id, email) continua (o upsert do sync depende dele).
--     Validado antes: 0 violacoes e 0 e-mails nulos.
--  3. "members: edicao por admin" refeita com is_church_admin(church_id) no using e no with check.
--     Antes consultava profiles direto e nao checava perfil ativo (admin com perfil desativado e vinculo ativo ainda editava membros).
--  4. audit_log: linhas com action 'member%' (member_created, member_updated, member_sync_conflict, members_synced...) so para admin da igreja;
--     as demais continuam por is_church_member. Antes qualquer vinculado lia o diff de dados pessoais. O INSERT nao muda.
-- Nao altera dados existentes.
--
-- ROLLBACK:
--   alter table public.members drop constraint if exists members_email_normalizado_chk;
--   alter table public.members drop column if exists app_locked_fields;
--   drop policy if exists "members: edicao por admin" on public.members;
--   create policy "members: edicao por admin" on public.members for update to authenticated
--     using ((church_id in (select uc.church_id from public.user_churches uc where uc.user_id = auth.uid() and uc.is_active = true))
--            and ((select p.role from public.profiles p where p.id = auth.uid()) = any (array['admin'::text, 'super_admin'::text])));
--   drop policy if exists audit_select_own_church on public.audit_log;
--   create policy audit_select_own_church on public.audit_log for select to authenticated using (public.is_church_member(church_id));

alter table public.members add column if not exists app_locked_fields text[] not null default '{}';

alter table public.members drop constraint if exists members_email_normalizado_chk;
alter table public.members add constraint members_email_normalizado_chk check (email = lower(btrim(email)));

drop policy if exists "members: edicao por admin" on public.members;
create policy "members: edicao por admin" on public.members
  for update to authenticated
  using (public.is_church_admin(church_id))
  with check (public.is_church_admin(church_id));

drop policy if exists audit_select_own_church on public.audit_log;
create policy audit_select_own_church on public.audit_log
  for select to authenticated
  using (
    case when coalesce(action, '') like 'member%'
         then public.is_church_admin(church_id)
         else public.is_church_member(church_id) end
  );
