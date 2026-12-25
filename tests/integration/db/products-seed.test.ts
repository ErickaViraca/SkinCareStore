import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { productsImportSql } from "@/db/products-import-sql";
import { type ImportRow, planCatalogImport } from "@/domain/catalog-import";

import { MIGRATIONS_FOLDER, type TestDatabase, createTestDatabase } from "../../helpers/pglite";

const DATA_FILE = "scripts/data/productos-iniciales.json";
const MIGRATION = readFileSync(join(MIGRATIONS_FOLDER, "0013_productos_iniciales.sql"), "utf8");
const plan = planCatalogImport(JSON.parse(readFileSync(DATA_FILE, "utf8")) as ImportRow[]);
const plannedVariants = plan.products.reduce((total, product) => total + product.variants.length, 0);

const count = async (t: TestDatabase, table: string): Promise<number> => {
  const { rows } = await t.client.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
  return rows[0]?.n ?? 0;
};

describe("productos iniciales (migración 0013)", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase({ keepCatalogSeed: true });
  });

  afterAll(async () => {
    await t.close();
  });

  it("el SQL es el que genera el script desde los datos (no se editó a mano)", () => {
    expect(MIGRATION).toBe(productsImportSql(plan, DATA_FILE));
  });

  it("crea todos los productos y variantes del plan: toda marca y categoría existe", async () => {
    expect(await count(t, "products")).toBe(plan.products.length);
    expect(await count(t, "product_variants")).toBe(plannedVariants);
  });

  it("todo entra sin publicar, con su marca, categoría, color y precio", async () => {
    const { rows } = await t.client.query(`
      SELECT p.published, b.name AS brand, c.name AS category, v.color, v.shade, v.sale_price_bs AS price
      FROM product_variants v
      JOIN products p ON p.id = v.product_id
      JOIN brands b ON b.id = p.brand_id
      JOIN categories c ON c.id = p.category_id
      WHERE p.slug = 'eucerin-oil-control-bloqueador'
      ORDER BY v.sku
    `);
    expect(rows).toEqual([
      {
        published: false,
        brand: "Eucerin",
        category: "Protector facial",
        color: "untinted",
        shade: null,
        price: "280.00",
      },
      {
        published: false,
        brand: "Eucerin",
        category: "Protector facial",
        color: "tinted",
        shade: "Tono claro",
        price: "280.00",
      },
      {
        published: false,
        brand: "Eucerin",
        category: "Protector facial",
        color: "tinted",
        shade: "Tono medio",
        price: "280.00",
      },
    ]);
  });

  it("aplicarla otra vez no agrega nada", async () => {
    await t.client.exec(MIGRATION);
    expect(await count(t, "products")).toBe(plan.products.length);
    expect(await count(t, "product_variants")).toBe(plannedVariants);
  });
});

describe("productos iniciales sobre productos cargados a mano", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase({ keepCatalogSeed: true });
  });

  afterAll(async () => {
    await t.close();
  });

  it("un producto que ya existía (mismo slug) no se toca ni recibe variantes", async () => {
    await t.client.exec(`
      DELETE FROM product_variants WHERE product_id IN (SELECT id FROM products WHERE slug = 'isdin-retinal');
      UPDATE products SET name = 'Retinal (a mano)' WHERE slug = 'isdin-retinal';
    `);
    await t.client.exec(MIGRATION);
    const { rows } = await t.client.query(
      "SELECT p.name, count(v.id)::int AS variants FROM products p LEFT JOIN product_variants v ON v.product_id = p.id WHERE p.slug = 'isdin-retinal' GROUP BY p.name",
    );
    expect(rows).toEqual([{ name: "Retinal (a mano)", variants: 0 }]);
  });
});
