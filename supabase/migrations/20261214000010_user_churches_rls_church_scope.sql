-- As políticas anteriores deixavam qualquer perfil admin criar, alterar e remover
-- vínculos de QUALQUER igreja (inclusive os próprios). Agora: super_admin sem
-- restrição; admin só nas igrejas em que já tem vínculo ativo; os demais apenas
-- leem os próprios vínculos.

-- security definer: a política de user_churches não pode consultar a própria
-- tabela sob RLS (recursão).
create or replace function public.my_admin_church_ids()
returns setof uuid
language sql stable security definer set search_path = public
as $$
  select uc.church_id from public.user_churches uc
  join public.profiles p on p.id = uc.user_id
  where uc.user_id = auth.uid() and uc.is_active and p.role = 'admin'
$$;
revoke all on function public.my_admin_church_ids() from public, anon;
grant execute on function public.my_admin_church_ids() to authenticated;

drop policy if exists uc_select on public.user_churches;
drop policy if exists uc_insert on public.user_churches;
drop policy if exists uc_update on public.user_churches;
drop policy if exists uc_delete on public.user_churches;

create policy uc_select on public.user_churches for select to authenticated
  using (
    user_id = auth.uid()
    or (select role from public.get_my_profile()) = 'super_admin'
    or church_id in (select public.my_admin_church_ids())
  );

create policy uc_insert on public.user_churches for insert to authenticated
  with check (
    (select role from public.get_my_profile()) = 'super_admin'
    or church_id in (select public.my_admin_church_ids())
  );

create policy uc_update on public.user_churches for update to authenticated
  using (
    (select role from public.get_my_profile()) = 'super_admin'
    or church_id in (select public.my_admin_church_ids())
  )
  with check (
    (select role from public.get_my_profile()) = 'super_admin'
    or church_id in (select public.my_admin_church_ids())
  );

create policy uc_delete on public.user_churches for delete to authenticated
  using (
    (select role from public.get_my_profile()) = 'super_admin'
    or church_id in (select public.my_admin_church_ids())
  );
