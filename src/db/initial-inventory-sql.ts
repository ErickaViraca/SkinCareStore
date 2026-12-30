import { type InitialInventoryPlan } from "@/domain/initial-inventory";
import { toDbMoney } from "@/domain/money";

/**
 * SQL de la migración de datos con el inventario inicial (decisión 50).
 * Lo genera `scripts/generate-initial-inventory.ts` desde la hoja de conteo; el
 * archivo resultante se revisa en el PR como cualquier migración.
 *
 * - Una compra "Inventario inicial" sin proveedor ni pago, con un lote por variante.
 *   El costo de la hoja es el costo real (no hay envío que repartir).
 * - Cada lote entra al stock con un movimiento `initial`.
 * - Las variantes se buscan por su código (SKU), que es el mismo en pruebas y en producción.
 * - Es idempotente: si ya hay un inventario inicial vigente, no agrega nada.
 * - Después sube al mínimo los precios que quedaron por debajo (como al registrar una compra).
 */

const quote = (value: string | null): string => (value === null ? "NULL" : `'${value.replaceAll("'", "''")}'`);

export function initialInventorySql(plan: InitialInventoryPlan, countedOn: string, source: string): string {
  if (plan.lots.length === 0) throw new RangeError("El inventario inicial no tiene ninguna unidad contada.");
  const rows = plan.lots.map(
    (lot) =>
      `    (${quote(lot.sku)}, ${lot.quantity}, ${toDbMoney(lot.costCents)}::numeric, ${quote(lot.expiresOn)}::date, ${quote(lot.lotCode)})`,
  );
  const units = plan.lots.reduce((total, lot) => total + lot.quantity, 0);

  return `-- Inventario inicial contado el ${countedOn} (decisión 50).
-- Generado por scripts/generate-initial-inventory.ts desde ${source}: no editar a mano.
-- ${plan.lots.length} variantes y ${units} unidades.
-- Idempotente: si ya hay un inventario inicial vigente, no agrega nada.

WITH counted (sku, quantity, cost_bs, expires_on, lot_code) AS (
  VALUES
${rows.join(",\n")}
),
initial AS (
  INSERT INTO purchases (kind, purchase_date, notes)
  SELECT 'initial', ${quote(countedOn)}::date, 'Inventario inicial: conteo de la tienda.'
  WHERE NOT EXISTS (SELECT 1 FROM purchases WHERE kind = 'initial' AND status = 'registered')
  RETURNING id
),
new_lots AS (
  INSERT INTO lots (purchase_id, variant_id, quantity, unit_price_bs, landed_unit_cost_bs, lot_code, expires_on)
  SELECT initial.id, product_variants.id, counted.quantity, counted.cost_bs, counted.cost_bs,
    counted.lot_code, counted.expires_on
  FROM counted
  JOIN product_variants ON product_variants.sku = counted.sku
  CROSS JOIN initial
  RETURNING id, variant_id, quantity, purchase_id
)
INSERT INTO stock_movements (variant_id, lot_id, quantity, type, purchase_id)
SELECT variant_id, id, quantity, 'initial', purchase_id FROM new_lots;
--> statement-breakpoint

-- Precios por debajo del nuevo mínimo: suben solos y quedan marcados "precio subido, revisar".
WITH below AS (
  SELECT product_variants.id, product_variants.sale_price_bs, v_variant_pricing.minimum_price_bs
  FROM product_variants
  JOIN v_variant_pricing ON v_variant_pricing.variant_id = product_variants.id
  WHERE product_variants.archived_at IS NULL
    AND v_variant_pricing.minimum_price_bs IS NOT NULL
    AND product_variants.sale_price_bs < v_variant_pricing.minimum_price_bs
),
raised AS (
  UPDATE product_variants
  SET sale_price_bs = below.minimum_price_bs, price_auto_raised_at = now(), updated_at = now()
  FROM below
  WHERE product_variants.id = below.id
  RETURNING product_variants.id, below.sale_price_bs AS old_price_bs, below.minimum_price_bs AS new_price_bs
)
INSERT INTO price_changes (variant_id, old_price_bs, new_price_bs, reason)
SELECT id, old_price_bs, new_price_bs, 'auto_cost' FROM raised;
`;
}
