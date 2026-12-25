import { PGlite } from "@electric-sql/pglite";
import { type PgliteDatabase, drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";

import * as schema from "@/db/schema";

export const MIGRATIONS_FOLDER = "src/db/migrations";

export interface TestDatabase {
  /** Cliente PGlite, para consultas SQL directas. */
  readonly client: PGlite;
  /** Cliente Drizzle con el esquema completo. */
  readonly db: PgliteDatabase<typeof schema>;
  /** Cierra la base y libera la memoria. */
  close(): Promise<void>;
}

/** Quita el catálogo inicial (migraciones 0011 y 0013): productos, variantes, categorías y marcas. */
const CLEAR_CATALOG_SEED = `
  DELETE FROM product_variants;
  DELETE FROM products;
  DELETE FROM categories WHERE parent_id IS NOT NULL;
  DELETE FROM categories;
  DELETE FROM brands;
`;

interface TestDatabaseOptions {
  /**
   * Conserva el catálogo inicial: marcas y categorías (migración 0011) y productos (migración 0013).
   * Por defecto se quitan, para que cada test arme su propio catálogo.
   */
  readonly keepCatalogSeed?: boolean;
}

/**
 * Crea una base Postgres nueva y en memoria (PGlite) con todas las
 * migraciones aplicadas (tablas, vistas, permisos y datos iniciales).
 * Cada llamada devuelve una base independiente: los tests no comparten datos.
 */
export async function createTestDatabase(options: TestDatabaseOptions = {}): Promise<TestDatabase> {
  const client = new PGlite();
  await client.waitReady;
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  if (!options.keepCatalogSeed) {
    await client.exec(CLEAR_CATALOG_SEED);
  }
  return { client, db, close: () => client.close() };
}

/** Crea una base PGlite vacía, sin migraciones. */
export async function createEmptyDatabase(): Promise<PGlite> {
  const client = new PGlite();
  await client.waitReady;
  return client;
}
