-- ministries / ministry_members: fecha leitura anônima e escrita sem escopo de igreja/papel.

drop policy if exists ministries_select_public on public.ministries;
drop policy if exists ministries_insert on public.ministries;
drop policy if exists ministries_update on public.ministries;
drop policy if exists ministries_delete on public.ministries;
drop policy if exists ministry_members_select_public on public.ministry_members;
drop policy if exists ministry_members_insert on public.ministry_members;
drop policy if exists ministry_members_update on public.ministry_members;
drop policy if exists ministry_members_delete on public.ministry_members;

-- super_admin também lê qualquer igreja: sem isso o UPDATE/DELETE dele não enxergaria as linhas.
create policy ministries_select on public.ministries for select to authenticated using (
  church_id in (select uc.church_id from public.user_churches uc where uc.user_id = auth.uid() and uc.is_active)
  or (select role from public.get_my_profile()) = 'super_admin'
);

create policy ministries_write on public.ministries for all to authenticated
using (
  (select role from public.get_my_profile()) = 'super_admin'
  or ((select role from public.get_my_profile()) = 'admin'
      and church_id in (select uc.church_id from public.user_churches uc where uc.user_id = auth.uid() and uc.is_active))
)
with check (
  (select role from public.get_my_profile()) = 'super_admin'
  or ((select role from public.get_my_profile()) = 'admin'
      and church_id in (select uc.church_id from public.user_churches uc where uc.user_id = auth.uid() and uc.is_active))
);

-- O escopo de ministry_members vem do ministério pai.
create policy ministry_members_select on public.ministry_members for select to authenticated using (
  exists (select 1 from public.ministries m where m.id = ministry_members.ministry_id)
);

create policy ministry_members_write on public.ministry_members for all to authenticated
using (
  (select role from public.get_my_profile()) = 'super_admin'
  or ((select role from public.get_my_profile()) = 'admin' and exists (
        select 1 from public.ministries m
        join public.user_churches uc on uc.church_id = m.church_id
        where m.id = ministry_members.ministry_id and uc.user_id = auth.uid() and uc.is_active))
)
with check (
  (select role from public.get_my_profile()) = 'super_admin'
  or ((select role from public.get_my_profile()) = 'admin' and exists (
        select 1 from public.ministries m
        join public.user_churches uc on uc.church_id = m.church_id
        where m.id = ministry_members.ministry_id and m.church_id = ministry_members.church_id
          and uc.user_id = auth.uid() and uc.is_active))
);

revoke all on public.ministries, public.ministry_members from anon, authenticated;
grant select, insert, update, delete on public.ministries, public.ministry_members to authenticated;
grant select, insert, update, delete on public.ministries, public.ministry_members to service_role;
