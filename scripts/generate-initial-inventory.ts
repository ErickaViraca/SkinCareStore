/**
 * Genera la migración de datos con el inventario inicial (decisión 50).
 *
 * Lee scripts/data/inventario-inicial.json (la hoja "INVENTARIO INICIAL" ya
 * contada), revisa cada fila y escribe el SQL en la migración vacía
 * `*_inventario_inicial_datos.sql`, que se crea antes con:
 *
 *   npx drizzle-kit generate --custom --name inventario_inicial_datos
 *
 * Si alguna fila tiene un error, lo muestra y no escribe nada.
 *
 * Uso: npm run import:inventario -- 2027-01-05   (fecha del conteo)
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import { type ImportRow, planCatalogImport } from "../src/domain/catalog-import";
import { type CountRow, planInitialInventory } from "../src/domain/initial-inventory";
import { initialInventorySql } from "../src/db/initial-inventory-sql";

const DATA_FILE = "scripts/data/inventario-inicial.json";
const PRODUCTS_FILE = "scripts/data/productos-iniciales.json";
const MIGRATIONS_DIR = "src/db/migrations";

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

const countedOn = process.argv[2] ?? "";
if (!/^\d{4}-\d{2}-\d{2}$/.test(countedOn)) fail("Falta la fecha del conteo: npm run import:inventario -- 2027-01-05");

const migration = readdirSync(MIGRATIONS_DIR).find((file) => file.endsWith("_inventario_inicial_datos.sql"));
if (!migration) fail("Primero crea la migración: npx drizzle-kit generate --custom --name inventario_inicial_datos");

const rows = JSON.parse(readFileSync(DATA_FILE, "utf8")) as CountRow[];
const plan = planInitialInventory(rows);

// Los códigos tienen que ser de las variantes cargadas con los productos iniciales.
const products = JSON.parse(readFileSync(PRODUCTS_FILE, "utf8")) as ImportRow[];
const knownSkus = new Set(
  planCatalogImport(products).products.flatMap((product) => product.variants.map((v) => v.sku)),
);
const unknown = plan.lots
  .filter((lot) => !knownSkus.has(lot.sku))
  .map((lot) => ({ sheetRow: lot.sheetRow, message: `El código ${lot.sku} no es de ninguna variante.` }));

const errors = [...plan.errors, ...unknown].sort((a, b) => a.sheetRow - b.sheetRow);
if (errors.length > 0) {
  fail(["Corrige estas filas de la hoja:", ...errors.map((e) => `  Fila ${e.sheetRow}: ${e.message}`)].join("\n"));
}

const target = path.join(MIGRATIONS_DIR, migration);
writeFileSync(target, initialInventorySql(plan, countedOn, DATA_FILE));
const units = plan.lots.reduce((total, lot) => total + lot.quantity, 0);
process.stdout.write(`${plan.lots.length} variantes y ${units} unidades → ${target}\n`);
process.stdout.write(`${plan.empty} variantes sin unidades quedan con stock 0.\n`);
