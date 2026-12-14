-- Código de barras único por igreja. Parcial: produtos sem código (NULL) não contam.
create unique index if not exists products_church_barcode_unique
  on public.products (church_id, barcode)
  where barcode is not null;
