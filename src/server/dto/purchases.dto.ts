import "server-only";

import { z } from "zod";

import { type Cents, cents, formatBs } from "@/domain/money";
import { summarizePurchase, unpaidAmount } from "@/domain/purchase";
import { isIsoDate, todayInBolivia } from "@/lib/dates";

import { moneySchema, optionalMoney } from "./fields.dto";
import { idSchema } from "./taxonomy.dto";

/** DTO para registrar una compra (§3.3, §4.2, §4.10). */

const MAX_PURCHASE_LINES = 100;
const MAX_PAYMENTS = 6;

const optionalText = (max: number): z.ZodType<string | null> =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .nullish()
    .transform((value) => value || null);

const isoDate = z.string({ error: "Elige la fecha." }).refine(isIsoDate, "Fecha inválida.");

const optionalIsoDate = z
  .string()
  .nullish()
  .transform((value) => value?.trim() || null)
  .refine((value) => value === null || isIsoDate(value), "Fecha inválida.");

const units = (message: string) =>
  z.coerce.number({ error: message }).int(message).min(0, message).max(100_000, "Máximo 100.000 unidades.");

const lineSchema = z
  .object({
    variantId: idSchema,
    quantity: units("Escribe cuántas unidades.").refine((value) => value > 0, "Escribe cuántas unidades."),
    freeQuantity: units("Escribe un número entero (0 si no hubo regalo).").default(0),
    unitPrice: optionalMoney.transform((value) => value ?? cents(0)),
    isGift: z.boolean().default(false),
    lotCode: optionalText(40),
    expiresOn: optionalIsoDate,
  })
  .superRefine((line, context) => {
    if (line.isGift && line.freeQuantity > 0) {
      context.addIssue({
        code: "custom",
        path: ["freeQuantity"],
        message: "Un regalo de otro producto no lleva regalos propios.",
      });
    }
    if (!line.isGift && line.unitPrice === 0) {
      context.addIssue({ code: "custom", path: ["unitPrice"], message: "Escribe el precio, o márcalo como regalo." });
    }
  })
  // Un regalo de otro producto cuesta 0, aunque el formulario haya enviado un precio (§4.3).
  .transform((line) => (line.isGift ? { ...line, unitPrice: cents(0) } : line));

const paymentSchema = z.object({
  source: z.enum(["account", "partner"], { error: "Elige con qué dinero se pagó." }),
  payerId: idSchema,
  amount: moneySchema.refine((value) => value > 0, "El monto debe ser mayor a 0."),
});

export const registerPurchaseSchema = z
  .object({
    supplierId: z.uuid({ error: "Elige el proveedor." }),
    purchaseDate: isoDate.refine((value) => value <= todayInBolivia(), "La fecha no puede ser futura."),
    invoiceNumber: optionalText(40),
    shipping: optionalMoney.transform((value) => value ?? cents(0)),
    notes: optionalText(1000),
    lines: z
      .array(lineSchema, { error: "Agrega al menos un producto." })
      .min(1, "Agrega al menos un producto.")
      .max(MAX_PURCHASE_LINES, `Máximo ${MAX_PURCHASE_LINES} líneas por compra.`),
    payments: z
      .array(paymentSchema, { error: "Indica con qué dinero se pagó." })
      .min(1, "Indica con qué dinero se pagó.")
      .max(MAX_PAYMENTS, `Máximo ${MAX_PAYMENTS} pagos por compra.`),
  })
  .superRefine((purchase, context) => {
    const total = totalIfValid(purchase);
    const unpaid = total === null || purchase.payments.length === 0 ? 0 : unpaidAmount(total, purchase.payments);
    if (total !== null && unpaid !== 0) {
      context.addIssue({ code: "custom", path: ["payments"], message: unpaidMessage(total, unpaid) });
    }
    const payers = purchase.payments.map((payment) => payment.payerId);
    if (new Set(payers).size !== payers.length) {
      context.addIssue({
        code: "custom",
        path: ["payments"],
        message: "Cada cuenta o socia va en una sola línea de pago.",
      });
    }
  });

export type RegisterPurchaseInput = z.output<typeof registerPurchaseSchema>;

/** Total de la compra, o `null` si alguna línea ya tiene errores (se muestran esos primero). */
function totalIfValid(purchase: { shipping: Cents; lines: Parameters<typeof summarizePurchase>[1] }): Cents | null {
  try {
    return summarizePurchase(purchase.shipping, purchase.lines).total;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function unpaidMessage(total: Cents, unpaid: Cents): string {
  const gap = formatBs(cents(Math.abs(unpaid)));
  return unpaid > 0
    ? `Faltan ${gap}: los pagos tienen que sumar ${formatBs(total)}.`
    : `Sobran ${gap}: los pagos tienen que sumar ${formatBs(total)}.`;
}

/** Una compra en la lista del panel. */
export interface PurchaseListItemDto {
  readonly id: string;
  /** "AAAA-MM-DD". */
  readonly purchaseDate: string;
  readonly supplierName: string;
  readonly invoiceNumber: string | null;
  readonly voided: boolean;
  readonly units: number;
  readonly totalCents: Cents;
}

/** Un lote (línea) de una compra. */
interface PurchaseLotDto {
  readonly id: string;
  readonly productId: string;
  readonly productName: string;
  readonly brandName: string;
  readonly sku: string;
  readonly color: "untinted" | "tinted" | null;
  readonly shade: string | null;
  readonly presentation: string | null;
  readonly quantity: number;
  readonly freeQuantity: number;
  readonly isGift: boolean;
  readonly unitPriceCents: Cents;
  readonly landedUnitCostCents: Cents;
  readonly lotCode: string | null;
  readonly expiresOn: string | null;
}

/** Una compra completa, para su ficha. */
export interface PurchaseDetailDto extends PurchaseListItemDto {
  readonly shippingCents: Cents;
  readonly notes: string | null;
  readonly voidReason: VoidReason | null;
  readonly voidComment: string | null;
  readonly refundAccountName: string | null;
  /** Lo que puso la tienda (Caja y Banco): lo que vuelve a una cuenta al anular. */
  readonly storePaidCents: Cents;
  /** Por qué no se puede anular, o `null` si se puede (o si ya está anulada). */
  readonly voidBlockedReason: string | null;
  readonly lots: readonly PurchaseLotDto[];
  readonly payments: readonly {
    readonly source: "account" | "partner";
    readonly payerName: string;
    readonly amountCents: Cents;
  }[];
}

/** Lo que el formulario de compra ofrece para elegir. */
export interface PurchaseFormOptionsDto {
  readonly suppliers: readonly { readonly id: string; readonly name: string }[];
  readonly variants: readonly Omit<
    PurchaseLotDto,
    | "productId"
    | "quantity"
    | "freeQuantity"
    | "isGift"
    | "unitPriceCents"
    | "landedUnitCostCents"
    | "lotCode"
    | "expiresOn"
  >[];
  readonly payers: readonly { readonly id: string; readonly name: string; readonly source: "account" | "partner" }[];
}

/** Motivos para anular una compra (decisión 49). */
export const VOID_REASONS = ["not_arrived", "entry_error", "other"] as const;
type VoidReason = (typeof VOID_REASONS)[number];

export const voidPurchaseSchema = z
  .object({
    id: idSchema,
    reason: z.enum(VOID_REASONS, { error: "Elige el motivo." }),
    comment: optionalText(500),
    refundAccountId: z
      .union([idSchema, z.literal("")])
      .nullish()
      .transform((value) => value || null),
  })
  .superRefine((input, context) => {
    if (input.reason === "other" && input.comment === null) {
      context.addIssue({ code: "custom", path: ["comment"], message: "Cuenta qué pasó." });
    }
  });
export type VoidPurchaseInput = z.output<typeof voidPurchaseSchema>;
