-- Advisor extension_in_public: a extensao unaccent estava em public. Nada no banco nem nos apps (estoque, poiema-store)
-- a usa (nenhuma funcao, indice, view, politica ou default referencia). Move para o schema extensions, onde ja ficam
-- pgcrypto, uuid-ossp e pg_net; as 4 funcoes dela saem de public (e da API REST) junto.
-- Quem precisar no futuro chama extensions.unaccent(...).
--
-- ROLLBACK:
--   alter extension unaccent set schema public;
alter extension unaccent set schema extensions;
