-- Remove 6 funcoes de public sem uso (linter: function_search_path_mutable). Evidencia em 28/12/2026:
--   * codigo: nenhuma chamada (.rpc) no estoque-clean nem no poiema-store (que so usa .from('store_*'));
--     so aparecem em supabase/tests/anon_grants.sql (ajustado junto), nos tipos gerados e em comentarios de migration;
--   * banco: nenhuma policy, view, funcao (em qualquer schema), default de coluna ou gatilho depende delas; nao ha Edge Functions;
--   * logs de API (24 h): so pendencias_resumo, pendencias_itens e integracoes_status foram chamadas por RPC.
-- Limite: track_functions = none (sem contador historico) e nao ha como ver scripts externos; por isso o rollback abaixo recria tudo.
-- create_user_saas era SECURITY DEFINER sem search_path e cria perfil com qualquer papel (EXECUTE ja revogado na 20261214000011);
-- o saldo de estoque hoje e dos gatilhos de stock_movements (increment_stock/decrement_stock sobraram).
-- Sem cascade: se algo dependesse delas, o drop falharia.
--
-- ROLLBACK (recria com as definicoes e os grants de antes; ACL original de cada uma entre parenteses):
--   -- create_user_saas (so postgres)
--   create or replace function public.create_user_saas(email text, password text, user_name text, user_role text, church uuid)
--   returns uuid language plpgsql security definer as $f$
--   declare
--     new_user_id uuid;
--   begin
--     new_user_id := (select id from auth.users where email = email limit 1);
--     if new_user_id is null then
--       new_user_id := gen_random_uuid();
--       insert into auth.users (id, email, encrypted_password) values (new_user_id, email, crypt(password, gen_salt('bf')));
--     end if;
--     insert into profiles (id, church_id, name, role) values (new_user_id, church, user_name, user_role);
--     return new_user_id;
--   end;
--   $f$;
--   revoke all on function public.create_user_saas(text, text, text, text, uuid) from public, anon, authenticated, service_role;
--   -- decrement_stock / increment_stock (authenticated + service_role)
--   create or replace function public.decrement_stock(pid uuid, qty integer) returns void language sql as
--     $f$ update products set quantity = quantity - qty where id = pid; $f$;
--   create or replace function public.increment_stock(pid uuid, qty integer) returns void language sql as
--     $f$ update products set quantity = quantity + qty where id = pid; $f$;
--   revoke all on function public.decrement_stock(uuid, integer), public.increment_stock(uuid, integer) from public, anon;
--   grant execute on function public.decrement_stock(uuid, integer), public.increment_stock(uuid, integer) to authenticated, service_role;
--   -- get_my_church / is_admin (authenticated + service_role)
--   create or replace function public.get_my_church() returns uuid language sql stable as
--     $f$ select church_id from profiles where id = auth.uid(); $f$;
--   create or replace function public.is_admin() returns boolean language sql stable as
--     $f$ select role = 'admin' from profiles where id = auth.uid(); $f$;
--   revoke all on function public.get_my_church(), public.is_admin() from public, anon;
--   grant execute on function public.get_my_church(), public.is_admin() to authenticated, service_role;
--   -- generate_random_user_number (so service_role)
--   create or replace function public.generate_random_user_number() returns bigint language plpgsql as $f$
--   declare v bigint;
--   begin
--     loop
--       v := (floor(random() * 9223372036854775807)::bigint);
--       if not exists (select 1 from public.profiles p where p.user_number = v) then
--         return v;
--       end if;
--     end loop;
--   end;
--   $f$;
--   revoke all on function public.generate_random_user_number() from public, anon;
--   grant execute on function public.generate_random_user_number() to service_role;
--   -- depois do rollback, regenere lib/supabase/database.types.ts (as funcoes voltam a aparecer em Functions).

drop function if exists public.create_user_saas(text, text, text, text, uuid);
drop function if exists public.decrement_stock(uuid, integer);
drop function if exists public.increment_stock(uuid, integer);
drop function if exists public.is_admin();
drop function if exists public.get_my_church();
drop function if exists public.generate_random_user_number();
