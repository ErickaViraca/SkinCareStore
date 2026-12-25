/**
 * Genera la migración de datos con los productos iniciales (docs/ESPECIFICACION.md §9).
 *
 * Lee scripts/data/productos-iniciales.json (la hoja "REVISIÓN PRODUCTOS" ya
 * revisada), arma el plan con las reglas acordadas y escribe el SQL en
 * src/db/migrations/0013_productos_iniciales.sql. Muestra las filas que no se cargan.
 *
 * Uso: npm run import:productos
 */
import { readFileSync, writeFileSync } from "node:fs";

import { type ImportRow, planCatalogImport } from "../src/domain/catalog-import";
import { productsImportSql } from "../src/db/products-import-sql";

const DATA_FILE = "scripts/data/productos-iniciales.json";
const MIGRATION_FILE = "src/db/migrations/0013_productos_iniciales.sql";

const rows = JSON.parse(readFileSync(DATA_FILE, "utf8")) as ImportRow[];
const plan = planCatalogImport(rows);
writeFileSync(MIGRATION_FILE, productsImportSql(plan, DATA_FILE));

const variants = plan.products.reduce((total, product) => total + product.variants.length, 0);
process.stdout.write(`${plan.products.length} productos y ${variants} variantes → ${MIGRATION_FILE}\n`);
for (const row of plan.skipped) {
  process.stdout.write(`  No se carga la fila ${row.sheetRow}: ${row.reason}\n`);
}
