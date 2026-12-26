import "server-only";

import { type Database, getDb } from "@/db/client";
import { type SupplierInput } from "@/server/dto/suppliers.dto";
import { NotFoundError } from "@/server/errors/app-error";
import { createLogger } from "@/server/logger/logger";
import {
  type SupplierListRow,
  type SupplierRow,
  insertSupplier,
  listSuppliersWithPurchaseCount,
  setSupplierActive,
  updateSupplier,
} from "@/server/repositories/suppliers.repository";

/**
 * Casos de uso de proveedores (§3.3, etapa 4a). Nada se borra: un proveedor
 * archivado deja de ofrecerse al registrar compras, pero sus compras se conservan.
 */

const logger = createLogger("service:suppliers");

const notFound = (): NotFoundError => new NotFoundError("El proveedor no existe.");

export function listSuppliers(db: Database = getDb()): Promise<SupplierListRow[]> {
  return listSuppliersWithPurchaseCount(db);
}

export async function createSupplier(input: SupplierInput, db: Database = getDb()): Promise<SupplierRow> {
  const supplier = await insertSupplier(db, input);
  logger.info("Proveedor creado", { supplierId: supplier.id });
  return supplier;
}

export async function editSupplier(id: string, input: SupplierInput, db: Database = getDb()): Promise<SupplierRow> {
  const supplier = await updateSupplier(db, id, input);
  if (!supplier) throw notFound();
  logger.info("Proveedor actualizado", { supplierId: id });
  return supplier;
}

export async function archiveSupplier(id: string, db: Database = getDb()): Promise<SupplierRow> {
  const supplier = await setSupplierActive(db, id, false);
  if (!supplier) throw notFound();
  logger.info("Proveedor archivado", { supplierId: id });
  return supplier;
}

export async function restoreSupplier(id: string, db: Database = getDb()): Promise<SupplierRow> {
  const supplier = await setSupplierActive(db, id, true);
  if (!supplier) throw notFound();
  logger.info("Proveedor reactivado", { supplierId: id });
  return supplier;
}
