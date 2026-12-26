import "server-only";

import { z } from "zod";

import { type Cents, parseMoneyInput } from "@/domain/money";

/** Campos comunes de los formularios: montos y porcentajes escritos como en Bolivia ("289,90"). */

/** Monto escrito en el formulario ("289,90") → centavos. */
export const moneySchema = z.string({ error: "Escribe el monto." }).transform((text, context): Cents => {
  const amount = parseMoneyInput(text);
  if (amount === null) {
    context.addIssue({ code: "custom", message: "Monto inválido. Ejemplo: 289,90" });
    return z.NEVER;
  }
  return amount;
});

export const optionalMoney = z
  .string()
  .nullish()
  .transform((text, context): Cents | null => {
    if (!text?.trim()) return null;
    const amount = parseMoneyInput(text);
    if (amount === null) {
      context.addIssue({ code: "custom", message: "Monto inválido. Ejemplo: 20,00" });
      return z.NEVER;
    }
    return amount;
  });

/** Porcentaje de margen ("25" o "25,5") → texto para la base ("25.5"). Vacío → `null`. */
export const optionalPercent = z
  .string()
  .nullish()
  .transform((text, context): string | null => {
    const value = text?.trim() ?? "";
    if (value === "") return null;
    if (!/^\d{1,3}(?:[.,]\d{1,2})?$/.test(value)) {
      context.addIssue({ code: "custom", message: "Porcentaje inválido. Ejemplo: 25" });
      return z.NEVER;
    }
    return value.replace(",", ".");
  });
