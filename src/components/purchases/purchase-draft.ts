import { type PurchaseLineInput } from "@/domain/costing";
import { type Cents, cents, parseMoneyInput } from "@/domain/money";
import { type PurchaseSummary, summarizePurchase, unpaidAmount } from "@/domain/purchase";

/**
 * Borrador del formulario de compra: lo que la usuaria va escribiendo, como
 * texto. De aquí salen el resumen en vivo (costo real, total, cuánto falta
 * pagar) y lo que se envía al servidor, que vuelve a validar todo.
 */

export interface LineDraft {
  /** Para la `key` de React; no se envía. */
  readonly key: number;
  readonly variantId: string | null;
  readonly quantity: string;
  readonly freeQuantity: string;
  readonly unitPrice: string;
  readonly isGift: boolean;
  readonly expiresOn: string;
  readonly lotCode: string;
}

export interface PaymentDraft {
  readonly key: number;
  /** "account:<id>" o "partner:<id>"; vacío si todavía no se eligió. */
  readonly payer: string;
  readonly amount: string;
}

export interface PurchaseDraft {
  readonly supplierId: string;
  readonly purchaseDate: string;
  readonly invoiceNumber: string;
  readonly shipping: string;
  readonly notes: string;
  readonly lines: readonly LineDraft[];
  readonly payments: readonly PaymentDraft[];
}

let nextKey = 0;

export function emptyLine(): LineDraft {
  nextKey += 1;
  return {
    key: nextKey,
    variantId: null,
    quantity: "",
    freeQuantity: "",
    unitPrice: "",
    isGift: false,
    expiresOn: "",
    lotCode: "",
  };
}

export function emptyPayment(payer = "", amount = ""): PaymentDraft {
  nextKey += 1;
  return { key: nextKey, payer, amount };
}

export function emptyDraft(today: string): PurchaseDraft {
  return {
    supplierId: "",
    purchaseDate: today,
    invoiceNumber: "",
    shipping: "",
    notes: "",
    lines: [emptyLine()],
    payments: [emptyPayment()],
  };
}

const wholeNumber = (text: string, fallback: number | null): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return fallback;
  return /^\d{1,6}$/.test(trimmed) ? Number(trimmed) : null;
};

/** Una línea como número, o `null` si todavía está incompleta o tiene algo mal escrito. */
export function parseLine(line: LineDraft): PurchaseLineInput | null {
  const quantity = wholeNumber(line.quantity, null);
  const freeQuantity = line.isGift ? 0 : wholeNumber(line.freeQuantity, 0);
  const unitPrice = line.isGift ? cents(0) : parseMoneyInput(line.unitPrice.trim());
  if (quantity === null || quantity <= 0 || freeQuantity === null || unitPrice === null) return null;
  if (!line.isGift && unitPrice === 0) return null;
  return { quantity, freeQuantity, unitPrice, isGift: line.isGift };
}

/** Envío escrito → centavos; vacío es 0; `null` si está mal escrito. */
export function parseShipping(text: string): Cents | null {
  return text.trim() === "" ? cents(0) : parseMoneyInput(text.trim());
}

export interface LiveSummary extends PurchaseSummary {
  /** Lo que falta pagar (negativo si sobra). */
  readonly unpaid: Cents;
}

/**
 * Resumen en vivo, o `null` mientras alguna línea o el envío estén
 * incompletos (no se muestra un total que todavía no es real).
 */
export function liveSummary(draft: PurchaseDraft): LiveSummary | null {
  const shipping = parseShipping(draft.shipping);
  const lines = draft.lines.map(parseLine);
  if (shipping === null || lines.length === 0 || lines.some((line) => line === null)) return null;
  const summary = summarizePurchase(shipping, lines as PurchaseLineInput[]);
  const payments = draft.payments.map((payment) => ({ amount: parseMoneyInput(payment.amount.trim()) ?? cents(0) }));
  return { ...summary, unpaid: unpaidAmount(summary.total, payments) };
}

/** Lo que se envía a la acción del servidor. */
export function purchaseInput(draft: PurchaseDraft): Record<string, unknown> {
  return {
    supplierId: draft.supplierId,
    purchaseDate: draft.purchaseDate,
    invoiceNumber: draft.invoiceNumber,
    shipping: draft.shipping,
    notes: draft.notes,
    lines: draft.lines.map((line) => ({
      variantId: line.variantId ?? "",
      quantity: line.quantity,
      freeQuantity: line.isGift ? "0" : line.freeQuantity,
      unitPrice: line.isGift ? "0" : line.unitPrice,
      isGift: line.isGift,
      expiresOn: line.expiresOn,
      lotCode: line.lotCode,
    })),
    payments: draft.payments.map((payment) => {
      const [source = "", payerId = ""] = payment.payer.split(":");
      return { source, payerId, amount: payment.amount };
    }),
  };
}
