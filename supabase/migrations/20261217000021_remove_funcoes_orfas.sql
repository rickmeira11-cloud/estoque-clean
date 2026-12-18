-- Remove 3 funcoes de gatilho orfas (sem gatilho, sem uso no codigo, em outras funcoes, policies ou defaults;
-- sem EXECUTE para anon/authenticated/service_role). Sem cascade: se algo dependesse delas, o drop falharia.
-- update_stock duplicaria o estoque se ligada a um gatilho (o app usa increment_stock/decrement_stock).
--
-- ROLLBACK (definicoes atuais; o acl original era so postgres, entao revoga o EXECUTE padrao de PUBLIC):
--   create or replace function public.profiles_user_number_setter() returns trigger language plpgsql as $f$
--   begin
--     if new.user_number is null then
--       new.user_number := public.generate_random_user_number();
--     end if;
--     return new;
--   end;
--   $f$;
--   create or replace function public.set_church_id() returns trigger language plpgsql as $f$
--   begin
--     if new.church_id is null then
--       new.church_id := get_my_church();
--     end if;
--     return new;
--   end;
--   $f$;
--   create or replace function public.update_stock() returns trigger language plpgsql as $f$
--   begin
--     if new.type = 'in' then
--       update products set quantity = quantity + new.quantity where id = new.product_id;
--     else
--       update products set quantity = quantity - new.quantity where id = new.product_id;
--     end if;
--     return new;
--   end;
--   $f$;
--   revoke execute on function public.profiles_user_number_setter(), public.set_church_id(), public.update_stock()
--     from public, anon, authenticated, service_role;

drop function if exists public.profiles_user_number_setter();
drop function if exists public.set_church_id();
drop function if exists public.update_stock();
