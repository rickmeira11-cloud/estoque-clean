-- Qualquer usuário autenticado podia alterar o próprio role e virar super_admin.
-- RLS não compara valor antigo e novo, por isso os campos sensíveis são
-- protegidos por trigger. service_role e funções internas não são afetados.

create or replace function public.my_admin_church_ids()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select uc.church_id from public.user_churches uc
  join public.profiles p on p.id = uc.user_id
  where uc.user_id = auth.uid() and uc.is_active and p.role = 'admin' and p.is_active
$$;

-- Admin ativo gerencia quem é (ou está sendo aprovado) da própria igreja; nunca super_admin.
create or replace function public.can_manage_profile(target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles me where me.id = auth.uid() and me.role = 'admin' and me.is_active)
     and exists (
       select 1 from public.profiles t
       where t.id = target and t.role <> 'super_admin' and (
         t.church_id in (select public.my_admin_church_ids())
         or exists (select 1 from public.user_churches uc where uc.user_id = t.id and uc.church_id in (select public.my_admin_church_ids()))
         or (t.church_id is null and not t.is_active and not exists (select 1 from public.user_churches uc where uc.user_id = t.id))
       )
     )
$$;
revoke all on function public.can_manage_profile(uuid) from public, anon;
grant execute on function public.can_manage_profile(uuid) to authenticated;

create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if (select role from public.get_my_profile()) = 'super_admin' then return new; end if;

  if tg_op = 'INSERT' then
    if new.role <> 'viewer' or new.church_id is not null or new.is_active then
      raise exception 'Sem permissão para definir papel, igreja ou status' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.id = old.id and new.role is not distinct from old.role
     and new.church_id is not distinct from old.church_id
     and new.is_active is not distinct from old.is_active then
    return new;
  end if;

  if new.id <> old.id or old.id = auth.uid() then
    raise exception 'Não é permitido alterar o próprio papel, igreja ou status' using errcode = '42501';
  end if;
  if not public.can_manage_profile(old.id) then
    raise exception 'Sem permissão sobre este usuário' using errcode = '42501';
  end if;
  if new.role = 'super_admin' then
    raise exception 'Somente super_admin promove a super_admin' using errcode = '42501';
  end if;
  if new.church_id is distinct from old.church_id
     and not exists (select 1 from public.my_admin_church_ids() c where c = new.church_id) then
    raise exception 'Sem permissão sobre a igreja informada' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_profiles_protect on public.profiles;
create trigger trg_profiles_protect before insert or update on public.profiles
  for each row execute function public.protect_profile_privileges();

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;

create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or church_id = (select church_id from public.get_my_profile())
    or (select role from public.get_my_profile()) = 'super_admin'
    or public.can_manage_profile(id)
  );
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid() or (select role from public.get_my_profile()) = 'super_admin');
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or (select role from public.get_my_profile()) = 'super_admin' or public.can_manage_profile(id))
  with check (id = auth.uid() or (select role from public.get_my_profile()) = 'super_admin' or public.can_manage_profile(id));

-- Sem isto o admin vincularia qualquer pessoa à própria igreja e passaria a gerenciá-la.
drop policy if exists uc_insert on public.user_churches;
drop policy if exists uc_update on public.user_churches;
drop policy if exists uc_delete on public.user_churches;
create policy uc_insert on public.user_churches for insert to authenticated
  with check (
    (select role from public.get_my_profile()) = 'super_admin'
    or (church_id in (select public.my_admin_church_ids()) and public.can_manage_profile(user_id))
  );
create policy uc_update on public.user_churches for update to authenticated
  using (
    (select role from public.get_my_profile()) = 'super_admin'
    or (church_id in (select public.my_admin_church_ids()) and public.can_manage_profile(user_id))
  )
  with check (
    (select role from public.get_my_profile()) = 'super_admin'
    or (church_id in (select public.my_admin_church_ids()) and public.can_manage_profile(user_id))
  );
create policy uc_delete on public.user_churches for delete to authenticated
  using (
    (select role from public.get_my_profile()) = 'super_admin'
    or (church_id in (select public.my_admin_church_ids()) and public.can_manage_profile(user_id))
  );

-- Função sem uso no app, security definer e executável sem login, que cria perfil com qualquer papel.
revoke all on function public.create_user_saas(text, text, text, text, uuid) from public, anon, authenticated;
