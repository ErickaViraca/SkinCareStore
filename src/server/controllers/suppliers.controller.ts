import "server-only";

import { type SupplierDto } from "@/server/dto/suppliers.dto";
import { toSupplierDto } from "@/server/mappers/suppliers.mapper";
import { listSuppliers } from "@/server/services/suppliers.service";

import { requireAdmin } from "./session.controller";

/** Lecturas de la pantalla "Proveedores" (las escrituras están en `suppliers.actions.ts`). */

export async function loadSuppliers(): Promise<SupplierDto[]> {
  await requireAdmin();
  return (await listSuppliers()).map(toSupplierDto);
}
