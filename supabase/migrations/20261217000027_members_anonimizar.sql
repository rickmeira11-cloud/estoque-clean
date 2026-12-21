-- Anonimizar membro (LGPD): limpa os dados pessoais, bloqueia a reimportacao pelo e-mail e limpa o historico.
--
-- O que cria:
--   1. members.anonymized_at (marca o membro anonimizado; impede anonimizar duas vezes e permite o selo na lista).
--   2. public.members_bloqueados: lista de bloqueio (church_id + sha256 do e-mail normalizado). SELECT so para admin
--      da igreja; SEM policy de INSERT/UPDATE/DELETE (so a funcao grava). Desbloquear exige SQL manual (ver README).
--   3. public.email_block_hash(text): sha256 hex de lower(btrim(email)) (o sync calcula o mesmo hash em Node).
--   4. Trigger BEFORE INSERT OR UPDATE OF email em members: recusa e-mail que esta na lista de bloqueio.
--   5. public.anonymize_member(uuid, text): SECURITY DEFINER, so is_church_admin; confere o nome digitado; recusa
--      se houver perfil ativo com o mesmo e-mail; grava o bloqueio, limpa members, limpa as copias em
--      ministry_members (name, phone, email, photo_url, bio; profile_id so quando e o perfil do proprio membro),
--      limpa old_data/new_data do audit_log daquele membro e grava 'member_anonymized' so com nomes de campos.
--   6. public.members_anonymize_preview(uuid): contagem de coincidencias em profiles e store_people (so admin).
--
-- Decisoes aprovadas: sha256 simples (sem HMAC); excecao na description das linhas de auditoria DAQUELE membro,
-- so durante a anonimizacao (texto generico); trigger de reserva; anonymized_at.
--
-- ROLLBACK (nesta ordem; a anonimizacao em si NAO e reversivel, os dados limpos nao voltam):
--   drop trigger if exists members_bloqueio_email on public.members;
--   drop function if exists public.members_bloqueio_email_trg();
--   drop function if exists public.anonymize_member(uuid, text);
--   drop function if exists public.members_anonymize_preview(uuid);
--   drop function if exists public.email_block_hash(text);
--   drop table if exists public.members_bloqueados;
--   alter table public.members drop column if exists anonymized_at;

alter table public.members add column if not exists anonymized_at timestamptz;

create table public.members_bloqueados (
  id         uuid primary key default gen_random_uuid(),
  church_id  uuid not null references public.churches(id),
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  blocked_at timestamptz not null default now(),
  blocked_by uuid,
  constraint members_bloqueados_unico unique (church_id, email_hash)
);

alter table public.members_bloqueados enable row level security;
revoke all on table public.members_bloqueados from public, anon, authenticated;
grant select on table public.members_bloqueados to authenticated;
grant select on table public.members_bloqueados to service_role; -- o sync le a lista antes de criar/atualizar

create policy "members_bloqueados: leitura por admin da igreja" on public.members_bloqueados
  for select to authenticated using (public.is_church_admin(church_id));

create or replace function public.email_block_hash(p_email text)
returns text language sql immutable set search_path = public, extensions
as $$ select encode(extensions.digest(lower(btrim(p_email)), 'sha256'), 'hex') $$;
revoke all on function public.email_block_hash(text) from public, anon, authenticated;
grant execute on function public.email_block_hash(text) to service_role;

create or replace function public.members_bloqueio_email_trg()
returns trigger language plpgsql security definer set search_path = public, extensions
as $$
begin
  if new.email is not null and exists (
    select 1 from public.members_bloqueados b
    where b.church_id = new.church_id and b.email_hash = public.email_block_hash(new.email)
  ) then
    raise exception 'E-mail bloqueado: o titular foi anonimizado e pediu para nao ser recadastrado' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.members_bloqueio_email_trg() from public, anon, authenticated;

create trigger members_bloqueio_email
  before insert or update of email on public.members
  for each row execute function public.members_bloqueio_email_trg();

create or replace function public.members_anonymize_preview(p_member_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, extensions
as $$
declare m public.members%rowtype; h text;
begin
  select * into m from public.members where id = p_member_id;
  if not found or auth.uid() is null or not public.is_church_admin(m.church_id) then
    raise exception 'Membro nao encontrado ou sem permissao' using errcode = '42501';
  end if;
  if m.email is null then return jsonb_build_object('profiles_ativos', 0, 'profiles_total', 0, 'store_people', 0); end if;
  return jsonb_build_object(
    'profiles_ativos', (select count(*) from public.profiles p where p.is_active and lower(btrim(p.email)) = lower(btrim(m.email))),
    'profiles_total',  (select count(*) from public.profiles p where lower(btrim(p.email)) = lower(btrim(m.email))),
    'store_people',    (select count(*) from public.store_people s where s.church_id = m.church_id and lower(btrim(s.email)) = lower(btrim(m.email)))
  );
end $$;
revoke all on function public.members_anonymize_preview(uuid) from public, anon;
grant execute on function public.members_anonymize_preview(uuid) to authenticated;

create or replace function public.anonymize_member(p_member_id uuid, p_confirm_name text)
returns jsonb language plpgsql security definer set search_path = public, extensions
as $$
declare
  m public.members%rowtype;
  v_uid uuid := auth.uid();
  v_min int; v_aud int;
  v_norm constant text := '\s+';
  v_fields constant text[] := array[
    'full_name','email','source_row_id','submitted_at','birth_date','birth_state','spouse_name','children_info',
    'address_street','address_complement','neighborhood','city','phone','small_group','wants_to_host_group',
    'serves_in_ministry','wants_to_serve_other_ministry','accepts_communication','is_active','sheet_snapshot','app_locked_fields'];
begin
  select * into m from public.members where id = p_member_id for update;
  if not found or v_uid is null or not public.is_church_admin(m.church_id) then
    raise exception 'Membro nao encontrado ou sem permissao' using errcode = '42501';
  end if;
  if m.anonymized_at is not null then
    raise exception 'Membro ja anonimizado' using errcode = 'P0001';
  end if;
  if lower(regexp_replace(btrim(coalesce(p_confirm_name, '')), v_norm, ' ', 'g'))
     is distinct from lower(regexp_replace(btrim(m.full_name), v_norm, ' ', 'g')) then
    raise exception 'O nome digitado nao confere' using errcode = 'P0001';
  end if;
  if m.email is not null and exists (
    select 1 from public.profiles p where p.is_active and lower(btrim(p.email)) = lower(btrim(m.email))
  ) then
    raise exception 'Ha uma conta de acesso ativa com este e-mail. Desative a conta antes de anonimizar o membro.' using errcode = 'P0001';
  end if;

  -- 1. bloqueio: o sync e o cadastro manual deixam de aceitar este e-mail
  if m.email is not null then
    insert into public.members_bloqueados (church_id, email_hash, blocked_by)
    values (m.church_id, public.email_block_hash(m.email), v_uid)
    on conflict (church_id, email_hash) do nothing;
  end if;

  -- 2. copias em ministry_members (profile_id so sai quando e o perfil do proprio membro)
  update public.ministry_members mm set
    name = 'Membro anonimizado', phone = null, email = null, photo_url = null, bio = null,
    profile_id = case when mm.profile_id is not null and exists (
      select 1 from public.profiles p where p.id = mm.profile_id and lower(btrim(p.email)) = lower(btrim(m.email))
    ) then null else mm.profile_id end
  where mm.member_id = m.id;
  get diagnostics v_min = row_count;

  -- 3. historico: tira os valores, mantem acao e data; texto generico na description (excecao aprovada)
  update public.audit_log a set
    old_data = null,
    new_data = case when a.new_data ? 'fields' and (a.new_data - 'fields') = '{}'::jsonb then a.new_data else null end,
    description = case a.action
      when 'member_created'       then 'Cadastro manual de membro (dados removidos por anonimizacao)'
      when 'member_updated'       then 'Edicao de membro (dados removidos por anonimizacao)'
      when 'member_sync_conflict' then 'Conflito de sincronizacao de membro (dados removidos por anonimizacao)'
      else replace(a.description, m.full_name, 'Membro anonimizado') end
  where a.entity = 'members' and a.entity_id = m.id;
  get diagnostics v_aud = row_count;

  -- 4. o membro: mantem id, church_id, created_at e vinculos
  update public.members set
    full_name = 'Membro anonimizado', email = null, source_row_id = null, submitted_at = null,
    birth_date = null, birth_state = null, spouse_name = null, children_info = null,
    address_street = null, address_complement = null, neighborhood = null, city = null, phone = null,
    small_group = null, wants_to_host_group = null, serves_in_ministry = null, wants_to_serve_other_ministry = null,
    accepts_communication = false, is_active = false, sheet_snapshot = null, app_locked_fields = '{}',
    anonymized_at = now(), updated_at = now()
  where id = m.id;

  -- 5. registro da acao: so nomes de campos
  insert into public.audit_log (church_id, user_id, action, entity, entity_id, description, new_data)
  values (m.church_id, v_uid, 'member_anonymized', 'members', m.id, 'Membro anonimizado',
          jsonb_build_object('fields', to_jsonb(v_fields)));

  return jsonb_build_object('ministry_rows', v_min, 'audit_rows', v_aud);
end $$;
revoke all on function public.anonymize_member(uuid, text) from public, anon;
grant execute on function public.anonymize_member(uuid, text) to authenticated;
