-- Gatilhos de estoque em public.stock_movements: versiona o que so existia no banco e deixa UM unico dono do saldo.
-- Roda DEPOIS de 20261221000001_stock_movements_integridade (que cria trg_check_church_integrity e fecha a escrita na view).
--
-- Contexto: stock_movements tinha 5 gatilhos criados fora do repositorio. Dois deles recalculavam products.quantity:
--   trg_update_product_quantity (fn_update_product_quantity): filtra por church_id, conta 'adjustment' como +quantity, SECURITY DEFINER.
--   trg_update_quantity (update_product_quantity): sem filtro de church_id, 'adjustment' = 0, sem SECURITY DEFINER.
-- Os dois rodam AFTER INSERT em ordem alfabetica, entao trg_update_quantity rodava por ultimo e sobrescrevia o primeiro:
-- na pratica o ajuste nao entrava no saldo. Hoje nao ha dano (nenhuma movimentacao 'adjustment'; saldos iguais).
--
-- O que esta migration faz:
--   1. Aborta se products.quantity divergir, em qualquer produto, da soma calculada por fn_update_product_quantity.
--   2. create or replace das 4 funcoes que ficam (mesmo corpo), SECURITY DEFINER, set search_path = public, pg_temp.
--      EXECUTE so para o postgres (nada para public, anon, authenticated, service_role): gatilho nao precisa de grant.
--   3. drop trigger if exists + create trigger dos 4 gatilhos que ficam (mesmos eventos; a ordem de disparo e a alfabetica:
--      trg_audit_stock_movement, trg_update_last_purchase_value, trg_update_product_quantity; o BEFORE trg_check_stock_balance).
--   4. Remove trg_update_quantity e update_product_quantity() (redundantes).
--   5. create or replace view product_location_balance, identica a de hoje (sem DROP; ACL, dono e opcoes ficam como estao).
--      fn_check_stock_balance depende dela.
--
-- Semantica de 'adjustment' (a correta): delta COM SINAL (positivo soma, negativo subtrai), a mesma regra da view
-- product_location_balance. A tela de inventario nao usa 'adjustment': grava 'in' ou 'out' com quantity = abs(diferenca).
--
-- NAO muda: fn_check_stock_balance continua ignorando 'adjustment' e 'out' sem deposito; nao ha CHECK (quantity > 0).
--
-- ROLLBACK (volta ao estado de antes; a ordem importa: primeiro a funcao, depois o gatilho):
--   create or replace function public.update_product_quantity() returns trigger language plpgsql as $f$
--   begin
--     update products set quantity = (
--       select coalesce(sum(
--         case when type = 'in' then quantity
--              when type = 'out' then -quantity
--              else 0 end
--       ), 0)
--       from stock_movements
--       where product_id = new.product_id
--     ) where id = new.product_id;
--     return new;
--   end;
--   $f$;
--   revoke all on function public.update_product_quantity() from public, anon, authenticated, service_role;
--   create trigger trg_update_quantity after insert on public.stock_movements
--     for each row execute function update_product_quantity();
--   alter function public.fn_check_stock_balance()       reset search_path;
--   alter function public.fn_audit_stock_movement()      reset search_path;
--   alter function public.fn_update_last_purchase_value() reset search_path;
--   alter function public.fn_update_product_quantity()   reset search_path;
-- (a view nao muda: nao ha o que desfazer nela. As funcoes que ficam mantem o mesmo corpo.)

-- 1. Trava de seguranca: so segue se o saldo gravado bate com a soma de fn_update_product_quantity em todos os produtos.
do $$
declare n int;
begin
  select count(*) into n
  from public.products p
  where p.quantity is distinct from (
    select coalesce(sum(case
      when m.type = 'in'         then m.quantity
      when m.type = 'out'        then -m.quantity
      when m.type = 'adjustment' then m.quantity
      else 0 end), 0)
    from public.stock_movements m
    where m.product_id = p.id and m.church_id = p.church_id
  );
  if n > 0 then
    raise exception 'Abortado: % produto(s) com products.quantity diferente da soma das movimentacoes. Corrija os saldos antes.', n;
  end if;
end $$;

-- 2. Funcoes que ficam (corpo igual ao de hoje; muda so o search_path).
create or replace function public.fn_check_stock_balance()
 returns trigger
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $function$
DECLARE
  v_saldo integer;
BEGIN
  IF NEW.type IN ('out', 'transfer') AND NEW.location_id IS NOT NULL THEN
    SELECT COALESCE(
      (SELECT location_quantity
       FROM public.product_location_balance
       WHERE product_id  = NEW.product_id
         AND location_id = NEW.location_id
         AND church_id   = NEW.church_id
       LIMIT 1),
      0
    ) INTO v_saldo;

    IF NEW.quantity > v_saldo THEN
      RAISE EXCEPTION 'Saldo insuficiente. Disponível: %, Solicitado: %',
        v_saldo, NEW.quantity;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

create or replace function public.fn_audit_stock_movement()
 returns trigger
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $function$
DECLARE
  v_product_name text;
  v_location_name text;
  v_type_label text;
BEGIN
  SELECT name INTO v_product_name FROM public.products WHERE id = NEW.product_id;
  SELECT name INTO v_location_name FROM public.locations WHERE id = NEW.location_id;

  v_type_label := CASE NEW.type
    WHEN 'in'         THEN 'Entrada'
    WHEN 'out'        THEN 'Saída'
    WHEN 'transfer'   THEN 'Transferência'
    WHEN 'adjustment' THEN 'Ajuste'
    ELSE NEW.type
  END;

  INSERT INTO public.audit_log (
    church_id, user_id, action, entity, entity_id, description, new_data
  ) VALUES (
    NEW.church_id,
    auth.uid(),
    'create_movement',
    'stock_movements',
    NEW.id,
    v_type_label || ' de ' || NEW.quantity || ' ' || COALESCE(v_product_name, '?') ||
      CASE WHEN v_location_name IS NOT NULL THEN ' — ' || v_location_name ELSE '' END ||
      CASE WHEN NEW.note IS NOT NULL THEN ' (' || NEW.note || ')' ELSE '' END,
    row_to_json(NEW)::jsonb
  );
  RETURN NEW;
END;
$function$;

create or replace function public.fn_update_last_purchase_value()
 returns trigger
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $function$
BEGIN
  IF NEW.type = 'in' AND NEW.unit_cost IS NOT NULL THEN
    UPDATE public.products
    SET last_purchase_value = NEW.unit_cost
    WHERE id = NEW.product_id;
  END IF;
  RETURN NEW;
END;
$function$;

create or replace function public.fn_update_product_quantity()
 returns trigger
 language plpgsql
 security definer
 set search_path = public, pg_temp
as $function$
BEGIN
  UPDATE public.products
  SET quantity = (
    SELECT COALESCE(SUM(
      CASE
        WHEN type = 'in'         THEN quantity
        WHEN type = 'out'        THEN -quantity
        WHEN type = 'adjustment' THEN quantity
        ELSE 0
      END
    ), 0)
    FROM public.stock_movements
    WHERE product_id = NEW.product_id
      AND church_id  = NEW.church_id
  )
  WHERE id = NEW.product_id;
  RETURN NEW;
END;
$function$;

-- EXECUTE so para o postgres (o estado atual: {postgres=X/postgres}). Revogar de quem nao tem e inofensivo.
revoke all on function public.fn_check_stock_balance()       from public, anon, authenticated, service_role;
revoke all on function public.fn_audit_stock_movement()      from public, anon, authenticated, service_role;
revoke all on function public.fn_update_last_purchase_value() from public, anon, authenticated, service_role;
revoke all on function public.fn_update_product_quantity()   from public, anon, authenticated, service_role;

-- 3. Gatilhos que ficam (mesmos eventos de hoje).
drop trigger if exists trg_check_stock_balance on public.stock_movements;
create trigger trg_check_stock_balance before insert on public.stock_movements
  for each row execute function fn_check_stock_balance();

drop trigger if exists trg_audit_stock_movement on public.stock_movements;
create trigger trg_audit_stock_movement after insert on public.stock_movements
  for each row execute function fn_audit_stock_movement();

drop trigger if exists trg_update_last_purchase_value on public.stock_movements;
create trigger trg_update_last_purchase_value after insert on public.stock_movements
  for each row execute function fn_update_last_purchase_value();

drop trigger if exists trg_update_product_quantity on public.stock_movements;
create trigger trg_update_product_quantity after insert on public.stock_movements
  for each row execute function fn_update_product_quantity();

-- 4. Remove o gatilho redundante (primeiro o gatilho, depois a funcao).
drop trigger if exists trg_update_quantity on public.stock_movements;
drop function if exists public.update_product_quantity();

-- 5. View de saldo por deposito, exatamente como esta hoje (sem DROP, sem security_invoker, sem mexer em ACL).
create or replace view public.product_location_balance as
 SELECT p.church_id,
    p.id AS product_id,
    p.name AS product_name,
    p.category,
    p.unit,
    p.quantity AS total_quantity,
    l.id AS location_id,
    l.name AS location_name,
    COALESCE(sum(
        CASE
            WHEN (sm.type = 'in'::text) THEN sm.quantity
            WHEN (sm.type = 'out'::text) THEN (- sm.quantity)
            WHEN ((sm.type = 'transfer'::text) AND (sm.location_id = l.id)) THEN (- sm.quantity)
            WHEN ((sm.type = 'transfer'::text) AND (sm.destination_location_id = l.id)) THEN sm.quantity
            WHEN (sm.type = 'adjustment'::text) THEN sm.quantity
            ELSE 0
        END), (0)::bigint) AS location_quantity
   FROM ((products p
     CROSS JOIN locations l)
     LEFT JOIN stock_movements sm ON (((sm.product_id = p.id) AND (sm.church_id = p.church_id) AND ((sm.location_id = l.id) OR (sm.destination_location_id = l.id)))))
  WHERE ((p.is_active = true) AND (l.church_id = p.church_id) AND (l.is_active = true))
  GROUP BY p.church_id, p.id, p.name, p.category, p.unit, p.quantity, l.id, l.name
 HAVING (COALESCE(sum(
        CASE
            WHEN (sm.type = 'in'::text) THEN sm.quantity
            WHEN (sm.type = 'out'::text) THEN (- sm.quantity)
            WHEN ((sm.type = 'transfer'::text) AND (sm.location_id = l.id)) THEN (- sm.quantity)
            WHEN ((sm.type = 'transfer'::text) AND (sm.destination_location_id = l.id)) THEN sm.quantity
            WHEN (sm.type = 'adjustment'::text) THEN sm.quantity
            ELSE 0
        END), (0)::bigint) > 0)
  ORDER BY l.name, p.name;
