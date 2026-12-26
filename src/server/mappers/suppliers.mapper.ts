import "server-only";

import { type SupplierDto } from "@/server/dto/suppliers.dto";
import { type SupplierListRow } from "@/server/repositories/suppliers.repository";

/** Fila de la base → lo que necesita la pantalla de proveedores. */
export function toSupplierDto(row: SupplierListRow): SupplierDto {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    contactName: row.contactName,
    phone: row.phone,
    notes: row.notes,
    archived: !row.active,
    purchaseCount: row.purchaseCount,
  };
}
