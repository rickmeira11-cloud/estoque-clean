-- O código de barras passa a ser único só entre produtos ativos: desativar libera o código.
drop index if exists public.products_church_barcode_unique;
create unique index products_church_barcode_unique
  on public.products (church_id, barcode)
  where barcode is not null and is_active;
