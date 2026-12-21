-- Integridade entre igrejas em public.stock_movements e leitura/escrita da view de saldo.
--
-- Problema: a policy movements_insert so confere is_church_operator(church_id). Nada confere se product_id,
-- location_id e destination_location_id pertencem a essa igreja. Um operador da igreja X podia gravar uma movimentacao
-- com church_id = X para um produto/deposito de outra igreja (medido: o saldo do produto de outra igreja mudou).
-- Hoje ha 0 movimentacoes inconsistentes (produto, deposito ou destino de outra igreja).
--
-- O que faz:
--   1. fn_check_church_integrity() + trigger trg_check_church_integrity (BEFORE INSERT, por linha): recusa a linha se
--      o produto nao pertence a NEW.church_id, ou se location_id / destination_location_id (quando preenchidos) nao
--      pertencem a NEW.church_id. SECURITY DEFINER, search_path = public, pg_temp, EXECUTE so do postgres.
--      Mensagens genericas (nao revelam nome, id ou existencia de dados de outra igreja).
--      Ordem: gatilhos BEFORE disparam em ordem alfabetica; 'trg_check_church_integrity' < 'trg_check_stock_balance'
--      ('c' < 's' na 11a letra), entao a integridade roda ANTES da checagem de saldo.
--   2. revoke insert, update, delete na view product_location_balance para authenticated (nenhuma tela escreve nela;
--      so ha .select() nas 5 telas que a leem). SELECT continua. (O privilegio MAINTAIN 'm' da ACL nao e tocado.)
--
-- NAO muda: a view continua sem security_invoker (investigacao a parte); policies; dados.
--
-- ROLLBACK (nesta ordem):
--   drop trigger if exists trg_check_church_integrity on public.stock_movements;
--   drop function if exists public.fn_check_church_integrity();
--   grant insert, update, delete on public.product_location_balance to authenticated;

create or replace function public.fn_check_church_integrity()
 returns trigger
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.products p
    WHERE p.id = NEW.product_id AND p.church_id = NEW.church_id
  ) THEN
    RAISE EXCEPTION 'Produto inválido para esta igreja.' USING ERRCODE = '23514';
  END IF;

  IF NEW.location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.locations l
    WHERE l.id = NEW.location_id AND l.church_id = NEW.church_id
  ) THEN
    RAISE EXCEPTION 'Depósito de origem inválido para esta igreja.' USING ERRCODE = '23514';
  END IF;

  IF NEW.destination_location_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.locations l
    WHERE l.id = NEW.destination_location_id AND l.church_id = NEW.church_id
  ) THEN
    RAISE EXCEPTION 'Depósito de destino inválido para esta igreja.' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$;

revoke all on function public.fn_check_church_integrity() from public, anon, authenticated, service_role;

drop trigger if exists trg_check_church_integrity on public.stock_movements;
create trigger trg_check_church_integrity before insert on public.stock_movements
  for each row execute function fn_check_church_integrity();

revoke insert, update, delete on public.product_location_balance from authenticated;
