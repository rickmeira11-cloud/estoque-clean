-- user_churches.role aceitava qualquer texto. Passa a aceitar so os mesmos papeis de profiles.role (profiles_role_check).
-- Os dados atuais (super_admin, admin, operator) ja cumprem a regra. Nenhuma policy le essa coluna; isto so impede lixo.
--
-- rollback: alter table public.user_churches drop constraint user_churches_role_check;
-- types: sem-mudanca

alter table public.user_churches
  add constraint user_churches_role_check
  check (role = any (array['super_admin', 'admin', 'gerente', 'operator', 'viewer']));
