-- Migration B: get_my_profile / get_my_role / get_my_church_id passam a devolver vazio para perfil INATIVO.
-- Motivo: ~56 politicas de RLS usam essas funcoes (papel e igreja) e hoje valem tambem para perfil inativo
-- (4 perfis inativos ainda tem vinculo ativo; 1 perfil aponta para vinculo desativado). Uma correcao central cobre todas.
-- Efeito no app: o middleware do Gestoque ja manda inativo para /aguardando-aprovacao (claims do JWT); a pagina so faz signOut
-- e fica fora do matcher (sem loop). profiles_select continua liberando a propria linha (id = auth.uid()), entao
-- useProfile/Store ainda leem o proprio perfil. protect_profile_privileges (gatilho) passa a nao dar bypass a super_admin inativo.
-- O Poiema Store autoriza por getChurchId() (profiles.church_id) e escreve com service_role: NAO e coberto por esta migration.
--
-- ROLLBACK:
--   create or replace function public.get_my_profile() returns table(church_id uuid, role text) language sql stable security definer set search_path to 'public' as $$ select church_id, role from public.profiles where id = auth.uid(); $$;
--   create or replace function public.get_my_role() returns text language sql stable security definer set search_path to 'public' as $$ select role from public.profiles where id = auth.uid(); $$;
--   create or replace function public.get_my_church_id() returns uuid language sql stable security definer set search_path to 'public' as $$ select church_id from public.profiles where id = auth.uid(); $$;

create or replace function public.get_my_profile() returns table(church_id uuid, role text)
language sql stable security definer set search_path to 'public' as $$
  select p.church_id, p.role from public.profiles p where p.id = auth.uid() and p.is_active;
$$;
create or replace function public.get_my_role() returns text
language sql stable security definer set search_path to 'public' as $$
  select p.role from public.profiles p where p.id = auth.uid() and p.is_active;
$$;
create or replace function public.get_my_church_id() returns uuid
language sql stable security definer set search_path to 'public' as $$
  select p.church_id from public.profiles p where p.id = auth.uid() and p.is_active;
$$;
