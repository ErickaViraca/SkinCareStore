-- Margen mínimo de la tienda con modo y monto fijo (§4.5), editable en Configuración.
ALTER TYPE "public"."price_change_reason" ADD VALUE 'auto_margin';--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "default_margin_mode" "margin_mode" DEFAULT 'pct' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "default_margin_fixed_bs" numeric(12, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_default_margin_fixed_non_negative" CHECK ("settings"."default_margin_fixed_bs" >= 0);--> statement-breakpoint

-- Acordado con las dueñas: el mayor entre el costo + 20% y el costo + 50 Bs.
UPDATE "settings" SET "default_margin_mode" = 'max', "default_margin_pct" = 20, "default_margin_fixed_bs" = 50;--> statement-breakpoint

-- El precio mínimo usa el modo, el porcentaje y el monto de la tienda cuando la
-- variante no tiene margen propio. Es la misma lógica que resolveMarginPolicy
-- (src/domain/pricing.ts); el resto del cálculo no cambia (migración 0005).
CREATE OR REPLACE VIEW v_variant_pricing AS
WITH stock AS (
  SELECT
    ls.variant_id,
    SUM(ls.remaining * ls.landed_unit_cost_bs * 100) AS cost_num,
    SUM(ls.remaining) AS cost_den
  FROM v_lot_stock ls
  WHERE NOT ls.is_gift AND NOT ls.is_expired AND ls.remaining > 0
  GROUP BY ls.variant_id
),
last_paid AS (
  SELECT DISTINCT ON (l.variant_id)
    l.variant_id,
    l.landed_unit_cost_bs * 100 AS cost_cents
  FROM lots l
  JOIN purchases p ON p.id = l.purchase_id
  WHERE NOT l.is_gift AND p.status = 'registered'
  ORDER BY l.variant_id, p.purchase_date DESC, l.created_at DESC, l.id DESC
),
base AS (
  SELECT
    v.id AS variant_id,
    v.sale_price_bs,
    COALESCE(st.cost_num, lp.cost_cents) AS cost_num,
    COALESCE(st.cost_den, CASE WHEN lp.cost_cents IS NULL THEN NULL ELSE 1 END) AS cost_den,
    COALESCE(v.margin_mode, s.default_margin_mode) AS margin_mode,
    CASE
      WHEN v.margin_mode IS NULL THEN s.default_margin_pct
      ELSE COALESCE(v.margin_pct, s.default_margin_pct)
    END * 100 AS pct_hundredths,
    CASE
      WHEN v.margin_mode IS NULL THEN s.default_margin_fixed_bs
      ELSE v.margin_fixed_bs
    END * 100 AS fixed_cents
  FROM product_variants v
  CROSS JOIN settings s
  LEFT JOIN stock st ON st.variant_id = v.id
  LEFT JOIN last_paid lp ON lp.variant_id = v.id
),
fractions AS (
  SELECT
    b.*,
    b.cost_num * (10000 + b.pct_hundredths) AS pct_num,
    b.cost_den * 10000 AS pct_den,
    b.cost_num + b.fixed_cents * b.cost_den AS fixed_num,
    b.cost_den AS fixed_den
  FROM base b
),
raw AS (
  SELECT
    f.*,
    CASE
      WHEN f.margin_mode = 'pct' THEN f.pct_num
      WHEN f.margin_mode = 'fixed' THEN f.fixed_num
      WHEN f.pct_num * f.fixed_den >= f.fixed_num * f.pct_den THEN f.pct_num
      ELSE f.fixed_num
    END AS raw_num,
    CASE
      WHEN f.margin_mode = 'pct' THEN f.pct_den
      WHEN f.margin_mode = 'fixed' THEN f.fixed_den
      WHEN f.pct_num * f.fixed_den >= f.fixed_num * f.pct_den THEN f.pct_den
      ELSE f.fixed_den
    END AS raw_den
  FROM fractions f
)
SELECT
  r.variant_id,
  r.sale_price_bs,
  r.margin_mode,
  ROUND(r.cost_num / r.cost_den / 100, 4) AS average_cost_bs,
  (soleil_round_minimum_price(r.raw_num, r.raw_den) / 100)::numeric(12, 2) AS minimum_price_bs
FROM raw r;
