-- Nada novo nasce exposto: objetos criados pelo postgres (migrations) no schema public.
-- Tabelas/sequences: anon nao recebe nada por padrao. Funcoes: o EXECUTE de PUBLIC vem do default GLOBAL
-- (o "in schema" nao remove isso), por isso o revoke abaixo e sem "in schema".
-- ATENCAO: toda funcao nova passa a exigir "grant execute ... to authenticated" (e service_role) explicito,
-- inclusive funcoes usadas em politicas RLS. Gatilhos nao precisam.
-- Fora do alcance: defaults do supabase_admin (o postgres nao pode alterar), que so valem para objetos que ele cria (extensoes).
--
-- ROLLBACK:
--   alter default privileges for role postgres grant execute on functions to public;
--   (os revokes de tabela/sequence sao no-op: nao havia default concedido)

alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon;
alter default privileges for role postgres revoke execute on functions from public;
