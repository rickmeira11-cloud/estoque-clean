-- Etapa 1: revoga todos os privilégios do papel anon nas tabelas do Gestoque.
-- Evidência de não-uso (16/12/2026): nenhuma requisição anon a /rest, /storage ou /graphql nas últimas 24 h
-- de logs (a retenção da API do Supabase é de ~1 dia), nenhum cliente sem sessão lê estas tabelas no código
-- (login/seleção de igreja só usam auth ou rodam já autenticados; rotas de API usam service_role) e a RLS já
-- devolvia 0 linhas ao anon. Os grants eram excesso (padrão do Supabase para tabelas novas).
--
-- ROLLBACK (privilégios que o anon tinha antes):
--   grant select on public.churches, public.event_attachments, public.event_field_members,
--     public.event_field_values, public.event_type_fields, public.event_types,
--     public.product_location_balance, public.small_group_members, public.small_groups to anon;
--   grant select, insert, update, delete, truncate, references, trigger
--     on public.physical_inventories, public.physical_inventory_items to anon;
--   grant select, insert, update, delete on public.user_churches to anon;

revoke all on table
  public.churches,
  public.event_attachments,
  public.event_field_members,
  public.event_field_values,
  public.event_type_fields,
  public.event_types,
  public.physical_inventories,
  public.physical_inventory_items,
  public.product_location_balance,
  public.small_group_members,
  public.small_groups,
  public.user_churches
from anon;
