import "server-only";

import { and, asc, count, eq, sql } from "drizzle-orm";

import { type Database } from "@/db/client";
import { purchases, suppliers } from "@/db/schema";
import { createLogger } from "@/server/logger/logger";

import { firstOrThrow, withDatabaseErrors } from "./database-errors";

/** Acceso a la tabla `suppliers`. Patrón: **Repositorio / DAO**. No hay borrado: se archiva (`active`). */

const logger = createLogger("repository:suppliers");

export interface SupplierValues {
  readonly name: string;
  readonly city: string | null;
  readonly contactName: string | null;
  readonly phone: string | null;
  readonly notes: string | null;
}

export interface SupplierRow extends SupplierValues {
  readonly id: string;
  readonly active: boolean;
}

export interface SupplierListRow extends SupplierRow {
  readonly purchaseCount: number;
}

const columns = {
  id: suppliers.id,
  name: suppliers.name,
  city: suppliers.city,
  contactName: suppliers.contactName,
  phone: suppliers.phone,
  notes: suppliers.notes,
  active: suppliers.active,
};

const run = <T>(operation: string, query: () => Promise<T>): Promise<T> =>
  withDatabaseErrors(
    {
      logger,
      table: "suppliers",
      operation,
      conflictMessage: "Ya existe un proveedor con ese nombre.",
      checkViolations: { suppliers_name_not_blank: { field: "name", message: "Escribe el nombre." } },
    },
    query,
  );

/** Todos los proveedores (activos y archivados) con sus compras registradas, por nombre. */
export function listSuppliersWithPurchaseCount(db: Database): Promise<SupplierListRow[]> {
  return run("list", () =>
    db
      .select({ ...columns, purchaseCount: count(purchases.id) })
      .from(suppliers)
      .leftJoin(purchases, and(eq(purchases.supplierId, suppliers.id), eq(purchases.status, "registered")))
      .groupBy(suppliers.id)
      .orderBy(asc(sql`lower(${suppliers.name})`)),
  );
}

export async function findSupplierById(db: Database, id: string): Promise<SupplierRow | null> {
  const rows = await run("findById", () => db.select(columns).from(suppliers).where(eq(suppliers.id, id)).limit(1));
  return rows[0] ?? null;
}

export async function insertSupplier(db: Database, values: SupplierValues): Promise<SupplierRow> {
  const rows = await run("insert", () => db.insert(suppliers).values(values).returning(columns));
  return firstOrThrow(rows, "suppliers");
}

export async function updateSupplier(db: Database, id: string, values: SupplierValues): Promise<SupplierRow | null> {
  const rows = await run("update", () =>
    db
      .update(suppliers)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(suppliers.id, id))
      .returning(columns),
  );
  return rows[0] ?? null;
}

/** Archiva (`false`) o reactiva (`true`) un proveedor. */
export async function setSupplierActive(db: Database, id: string, active: boolean): Promise<SupplierRow | null> {
  const rows = await run("setActive", () =>
    db.update(suppliers).set({ active, updatedAt: new Date() }).where(eq(suppliers.id, id)).returning(columns),
  );
  return rows[0] ?? null;
}
