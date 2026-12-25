import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { type PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { MIGRATIONS_FOLDER, createEmptyDatabase } from "../../helpers/pglite";

const COLOR_MIGRATION = "0012_variante_color.sql";

const sqlFiles = readdirSync(MIGRATIONS_FOLDER)
  .filter((file) => file.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));

async function applyMigrations(client: PGlite, files: readonly string[]): Promise<void> {
  for (const file of files) {
    await client.exec(readFileSync(join(MIGRATIONS_FOLDER, file), "utf8"));
  }
}

describe("migración 0012: color de la variante", () => {
  let client: PGlite;

  beforeAll(async () => {
    client = await createEmptyDatabase();
    const index = sqlFiles.indexOf(COLOR_MIGRATION);
    await applyMigrations(client, sqlFiles.slice(0, index));

    // Datos de antes de la migración: una variante con tono y otra sin tono.
    await client.exec(`
      INSERT INTO brands (name, slug) VALUES ('Marca prueba', 'marca-prueba');
      INSERT INTO categories (name, slug) VALUES ('Categoría prueba', 'categoria-prueba');
      INSERT INTO products (name, slug, brand_id, category_id)
        SELECT 'Producto', 'producto', b.id, c.id FROM brands b, categories c
        WHERE b.slug = 'marca-prueba' AND c.slug = 'categoria-prueba';
      INSERT INTO product_variants (product_id, sku, shade, sale_price_bs)
        SELECT id, 'CON-TONO', 'Tono medio', 100 FROM products WHERE slug = 'producto';
      INSERT INTO product_variants (product_id, sku, sale_price_bs)
        SELECT id, 'SIN-TONO', 100 FROM products WHERE slug = 'producto';
    `);

    await applyMigrations(client, sqlFiles.slice(index));
  });

  afterAll(async () => {
    await client.close();
  });

  it("las variantes que ya tenían tono pasan a con color; las demás quedan sin dato", async () => {
    const { rows } = await client.query(
      "SELECT sku, color, shade FROM product_variants WHERE sku IN ('CON-TONO', 'SIN-TONO') ORDER BY sku",
    );
    expect(rows).toEqual([
      { sku: "CON-TONO", color: "tinted", shade: "Tono medio" },
      { sku: "SIN-TONO", color: null, shade: null },
    ]);
  });

  it("solo acepta los colores conocidos y el tono va solo con color", async () => {
    const update = (sql: string) => client.query(`UPDATE product_variants SET ${sql} WHERE sku = 'SIN-TONO'`);
    await expect(update("color = 'rojo'")).rejects.toThrow(/product_variants_color_known/);
    await expect(update("color = 'tinted'")).rejects.toThrow(/product_variants_shade_matches_color/);
    await expect(update("color = 'untinted', shade = 'Medio'")).rejects.toThrow(/product_variants_shade_matches_color/);
    await expect(update("color = 'untinted'")).resolves.toBeDefined();
  });
});
