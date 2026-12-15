-- Estrutura de fornecedor/NF-e nas entradas de estoque.
-- Só adiciona colunas anuláveis: as linhas atuais não mudam.
alter table public.stock_movements
  add column if not exists supplier_cnpj  text,
  add column if not exists nfe_key        text,
  add column if not exists nfe_number     text,
  add column if not exists nfe_issued_at  timestamptz,
  add column if not exists nfe_item       integer;

-- Chave de acesso tem 44 dígitos; CNPJ/CPF só dígitos.
alter table public.stock_movements
  drop constraint if exists stock_movements_nfe_key_format,
  add constraint stock_movements_nfe_key_format check (nfe_key is null or nfe_key ~ '^[0-9]{44}$'),
  drop constraint if exists stock_movements_supplier_cnpj_format,
  add constraint stock_movements_supplier_cnpj_format check (supplier_cnpj is null or supplier_cnpj ~ '^[0-9]{11}$|^[0-9]{14}$');

-- Uma nota gera uma linha por item, então a unicidade é (chave, item):
-- importar a mesma nota duas vezes falha, importar itens diferentes da mesma nota não.
create unique index if not exists stock_movements_nfe_key_item_uniq
  on public.stock_movements (nfe_key, nfe_item)
  where nfe_key is not null;

create index if not exists stock_movements_in_supplier_idx
  on public.stock_movements (church_id, created_at)
  where type = 'in' and supplier is not null;
