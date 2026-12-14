-- Valores lidos da planilha no último sync de Membros; um campo só é
-- sobrescrito quando a planilha muda em relação a esta cópia.
alter table public.members add column if not exists sheet_snapshot jsonb;
