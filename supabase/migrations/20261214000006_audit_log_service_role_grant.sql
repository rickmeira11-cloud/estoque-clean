-- O sync de Membros (service_role) registra execuções e conflitos no audit_log.
grant insert on public.audit_log to service_role;
