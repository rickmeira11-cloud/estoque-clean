-- types: sem-mudanca
-- Advisor auth_rls_initplan: 8 policies chamavam auth.uid()/auth.role() sem "(select ...)", reavaliando por linha.
-- Mesma regra, so embrulhada em (select ...). Roles, comando e tipo (permissive) nao mudam; alter policy troca so using/with check.
--
-- ROLLBACK (definicoes de antes; get_my_profile() e my_admin_church_ids() ja estavam em subselect):
--   alter policy profiles_insert on public.profiles with check ((id = auth.uid()) or ((select role from get_my_profile()) = 'super_admin'));
--   alter policy profiles_select on public.profiles using ((id = auth.uid()) or (church_id = (select church_id from get_my_profile())) or ((select role from get_my_profile()) = 'super_admin') or can_manage_profile(id));
--   alter policy profiles_update on public.profiles using ((id = auth.uid()) or ((select role from get_my_profile()) = 'super_admin') or can_manage_profile(id)) with check ((id = auth.uid()) or ((select role from get_my_profile()) = 'super_admin') or can_manage_profile(id));
--   alter policy push_own on public.push_subscriptions using (user_id = auth.uid()) with check (user_id = auth.uid());
--   alter policy cron_runs_select on public.cron_runs using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'super_admin' and p.is_active));
--   alter policy "members: escrita apenas service_role" on public.members using (auth.role() = 'service_role');
--   alter policy uc_select on public.user_churches using ((user_id = auth.uid()) or ((select role from get_my_profile()) = 'super_admin') or (church_id in (select my_admin_church_ids())));
--   alter policy ministry_members_write on public.ministry_members
--     using (((select role from get_my_profile()) = 'super_admin') or (((select role from get_my_profile()) = 'admin') and exists (select 1 from ministries m join user_churches uc on uc.church_id = m.church_id where m.id = ministry_members.ministry_id and uc.user_id = auth.uid() and uc.is_active)))
--     with check (((select role from get_my_profile()) = 'super_admin') or (((select role from get_my_profile()) = 'admin') and exists (select 1 from ministries m join user_churches uc on uc.church_id = m.church_id where m.id = ministry_members.ministry_id and m.church_id = ministry_members.church_id and uc.user_id = auth.uid() and uc.is_active)));

alter policy profiles_insert on public.profiles
  with check ((id = (select auth.uid())) or ((select role from get_my_profile()) = 'super_admin'));

alter policy profiles_select on public.profiles
  using ((id = (select auth.uid())) or (church_id = (select church_id from get_my_profile())) or ((select role from get_my_profile()) = 'super_admin') or can_manage_profile(id));

alter policy profiles_update on public.profiles
  using ((id = (select auth.uid())) or ((select role from get_my_profile()) = 'super_admin') or can_manage_profile(id))
  with check ((id = (select auth.uid())) or ((select role from get_my_profile()) = 'super_admin') or can_manage_profile(id));

alter policy push_own on public.push_subscriptions
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

alter policy cron_runs_select on public.cron_runs
  using (exists (select 1 from profiles p where p.id = (select auth.uid()) and p.role = 'super_admin' and p.is_active));

alter policy "members: escrita apenas service_role" on public.members
  using ((select auth.role()) = 'service_role');

alter policy uc_select on public.user_churches
  using ((user_id = (select auth.uid())) or ((select role from get_my_profile()) = 'super_admin') or (church_id in (select my_admin_church_ids())));

alter policy ministry_members_write on public.ministry_members
  using (((select role from get_my_profile()) = 'super_admin') or (((select role from get_my_profile()) = 'admin') and exists (select 1 from ministries m join user_churches uc on uc.church_id = m.church_id where m.id = ministry_members.ministry_id and uc.user_id = (select auth.uid()) and uc.is_active)))
  with check (((select role from get_my_profile()) = 'super_admin') or (((select role from get_my_profile()) = 'admin') and exists (select 1 from ministries m join user_churches uc on uc.church_id = m.church_id where m.id = ministry_members.ministry_id and m.church_id = ministry_members.church_id and uc.user_id = (select auth.uid()) and uc.is_active)));
