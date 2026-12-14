-- A API /api/push grava e lê com a service_role, que não tinha privilégio na tabela
-- (toda inscrição falhava com "permission denied for table push_subscriptions").
grant select, insert, update, delete on public.push_subscriptions to service_role;
