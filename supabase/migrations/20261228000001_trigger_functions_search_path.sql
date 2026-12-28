-- Fixa search_path = public, pg_temp nas 9 funcoes de gatilho que o linter acusa (function_search_path_mutable).
-- SOMENTE configuracao: o corpo de cada funcao nao muda (o teste confere o md5 do corpo). Sao SECURITY INVOKER; os grants nao mudam.
-- Por que e seguro: as 5 generate_* citam a sequence sem schema e todas estao em public; update_sale_total e
-- update_store_product_quantity ja qualificam public.; set_updated_at e set_product_location_updated_at so usam now() (pg_catalog).
-- Nenhuma usa extensions/auth/unaccent. Usadas pelo estoque (churches, ministries, ministry_members, ministry_schedules, products,
-- profiles, product_locations) e pelo poiema-store (store_*).
-- types: sem-mudanca  (funcoes de gatilho nao entram em database.types.ts)
--
-- ROLLBACK:
--   alter function public.generate_account_number()          reset search_path;
--   alter function public.generate_entry_number()            reset search_path;
--   alter function public.generate_financial_number()        reset search_path;
--   alter function public.generate_order_number()            reset search_path;
--   alter function public.generate_product_number()          reset search_path;
--   alter function public.update_sale_total()                reset search_path;
--   alter function public.update_store_product_quantity()    reset search_path;
--   alter function public.set_updated_at()                   reset search_path;
--   alter function public.set_product_location_updated_at()  reset search_path;

alter function public.generate_account_number()          set search_path = public, pg_temp;
alter function public.generate_entry_number()            set search_path = public, pg_temp;
alter function public.generate_financial_number()        set search_path = public, pg_temp;
alter function public.generate_order_number()            set search_path = public, pg_temp;
alter function public.generate_product_number()          set search_path = public, pg_temp;
alter function public.update_sale_total()                set search_path = public, pg_temp;
alter function public.update_store_product_quantity()    set search_path = public, pg_temp;
alter function public.set_updated_at()                   set search_path = public, pg_temp;
alter function public.set_product_location_updated_at()  set search_path = public, pg_temp;
