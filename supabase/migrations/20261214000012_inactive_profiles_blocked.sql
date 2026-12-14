-- Conta desativada não pode acessar: bloqueia o login e encerra as sessões.
-- Cadastro pendente (nunca aprovado) não é afetado, pois o trigger só age quando is_active muda.
create or replace function public.sync_profile_access()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if old.is_active and not new.is_active then
    update auth.users set banned_until = now() + interval '100 years' where id = new.id;
    delete from auth.sessions where user_id = new.id;
  elsif new.is_active and not old.is_active then
    update auth.users set banned_until = null where id = new.id;
  end if;
  return new;
end $$;
revoke all on function public.sync_profile_access() from public, anon, authenticated;

drop trigger if exists trg_profiles_access on public.profiles;
create trigger trg_profiles_access after update of is_active on public.profiles
  for each row execute function public.sync_profile_access();

-- Contas já desativadas (as que têm igreja ou vínculo; pendentes ficam de fora)
with inativas as (
  select p.id from public.profiles p
  where not p.is_active
    and (p.church_id is not null or exists (select 1 from public.user_churches uc where uc.user_id = p.id))
), sessoes as (
  delete from auth.sessions where user_id in (select id from inativas)
)
update auth.users set banned_until = now() + interval '100 years' where id in (select id from inativas);
