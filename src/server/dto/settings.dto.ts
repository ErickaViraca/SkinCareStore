import "server-only";

import { z } from "zod";

import { optionalMoney, optionalPercent } from "./fields.dto";

/** DTO del margen mínimo de la tienda (Configuración, §4.5). */

export const storeMarginSchema = z
  .object({
    mode: z.enum(["pct", "fixed", "max"], { error: "Elige cómo se calcula el margen." }),
    pct: optionalPercent,
    fixed: optionalMoney,
  })
  .superRefine((value, context) => {
    if (value.mode !== "fixed" && value.pct === null) {
      context.addIssue({ code: "custom", path: ["pct"], message: "Escribe el porcentaje." });
    }
    if (value.mode !== "pct" && value.fixed === null) {
      context.addIssue({ code: "custom", path: ["fixed"], message: "Escribe el monto." });
    }
  });
export type StoreMarginInput = z.output<typeof storeMarginSchema>;

/** Margen de la tienda para la pantalla. Monto en centavos; porcentaje como texto ("20.00"). */
export interface StoreMarginDto {
  readonly mode: "pct" | "fixed" | "max";
  readonly pct: string;
  readonly fixedCents: number;
}
