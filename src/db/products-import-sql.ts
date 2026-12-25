import { type ImportPlan } from "@/domain/catalog-import";
import { toDbMoney } from "@/domain/money";

/**
 * SQL de la migración de datos con los productos iniciales (docs/ESPECIFICACION.md §9).
 * Lo genera `scripts/generate-products-import.ts` a partir del plan; el archivo
 * resultante se revisa en el PR como cualquier migración.
 *
 * - Marca y categoría se buscan por su slug, que es el mismo en pruebas y en producción.
 * - Es idempotente: un producto cuyo slug ya existe (por ejemplo, cargado a mano)
 *   no se toca ni recibe variantes; aplicarla otra vez no agrega nada.
 * - Los productos entran sin publicar: se publican desde el panel cuando estén revisados.
 */

const quote = (value: string | null): string => (value === null ? "NULL" : `'${value.replaceAll("'", "''")}'`);

/** Arreglo de Postgres como texto: ["oily", "dry"] → "{oily,dry}". */
const skinTypesLiteral = (types: readonly string[]): string => "{" + types.join(",") + "}";

const tuple = (values: readonly string[]): string => `    (${values.join(", ")})`;

export function productsImportSql(plan: ImportPlan, source: string): string {
  const productRows = plan.products.map((product) =>
    tuple([
      quote(product.name),
      quote(product.slug),
      quote(product.brandSlug),
      quote(product.categorySlug),
      `${quote(skinTypesLiteral(product.skinTypes))}::text[]`,
    ]),
  );
  const variantRows = plan.products.flatMap((product) =>
    product.variants.map((variant) =>
      tuple([
        quote(product.slug),
        quote(variant.sku),
        quote(variant.color),
        quote(variant.shade),
        quote(variant.presentation),
        `${toDbMoney(variant.salePriceCents)}::numeric`,
      ]),
    ),
  );
  const variantCount = variantRows.length;

  return `-- Productos iniciales del Excel "CREMAS" (docs/ESPECIFICACION.md §9).
-- Generado por scripts/generate-products-import.ts desde ${source}: no editar a mano.
-- ${plan.products.length} productos y ${variantCount} variantes, sin publicar.
-- Idempotente: un producto cuyo slug ya existe no se toca ni recibe variantes.

WITH planned (name, slug, brand_slug, category_slug, skin_types) AS (
  VALUES
${productRows.join(",\n")}
),
created AS (
  INSERT INTO products (name, slug, brand_id, category_id, skin_types, published)
  SELECT planned.name, planned.slug, brands.id, categories.id, planned.skin_types, false
  FROM planned
  JOIN brands ON brands.slug = planned.brand_slug
  JOIN categories ON categories.slug = planned.category_slug
  ON CONFLICT (slug) DO NOTHING
  RETURNING id, slug
),
planned_variants (product_slug, sku, color, shade, presentation, sale_price_bs) AS (
  VALUES
${variantRows.join(",\n")}
)
INSERT INTO product_variants (product_id, sku, color, shade, presentation, sale_price_bs)
SELECT created.id, planned_variants.sku, planned_variants.color, planned_variants.shade,
  planned_variants.presentation, planned_variants.sale_price_bs
FROM planned_variants
JOIN created ON created.slug = planned_variants.product_slug
ON CONFLICT (sku) DO NOTHING;
`;
}
