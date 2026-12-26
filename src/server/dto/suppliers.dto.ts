import "server-only";

import { z } from "zod";

import { idSchema } from "./taxonomy.dto";

/** DTO de proveedores (§3.3). */

/** Texto opcional: vacío o solo espacios → `null`. */
const optionalText = (max: number): z.ZodType<string | null> =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullish()
    .transform((value) => value || null);

export const supplierInputSchema = z.object({
  name: z.string({ error: "Escribe el nombre." }).trim().min(1, "Escribe el nombre.").max(80, "Máximo 80 caracteres."),
  city: optionalText(60),
  contactName: optionalText(80),
  phone: optionalText(40),
  notes: optionalText(1000),
});
export type SupplierInput = z.output<typeof supplierInputSchema>;

export const updateSupplierSchema = supplierInputSchema.extend({ id: idSchema });

/** Un proveedor en la lista del panel. */
export interface SupplierDto {
  readonly id: string;
  readonly name: string;
  readonly city: string | null;
  readonly contactName: string | null;
  readonly phone: string | null;
  readonly notes: string | null;
  readonly archived: boolean;
  /** Compras registradas (sin las anuladas). */
  readonly purchaseCount: number;
}
