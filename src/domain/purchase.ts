import { type PurchaseLineInput, calculateLandedUnitCosts } from "./costing";
import { type Cents, cents } from "./money";

/**
 * Totales de una compra y su pago (docs/ESPECIFICACION.md §4.2 y §4.10).
 * Funciones puras: las usa el formulario (resumen en vivo) y el servidor (validación).
 */

/** Lo que cuesta una línea: unidades pagadas × precio. Las de regalo cuestan 0. */
export function lineSubtotal(line: PurchaseLineInput): Cents {
  return line.isGift ? cents(0) : cents(line.quantity * line.unitPrice);
}

/** Resumen de una compra: costo real por unidad de cada línea, unidades y total con envío. */
export interface PurchaseSummary {
  /** Costo real por unidad, en el orden de las líneas (§4.2). */
  readonly landedUnitCosts: readonly Cents[];
  /** Unidades que entran al stock: pagadas + regalo del mismo producto + regalos de otro producto. */
  readonly units: number;
  /** Productos + envío: lo que hay que pagar (§4.10). */
  readonly total: Cents;
}

export function summarizePurchase(shippingCost: Cents, lines: readonly PurchaseLineInput[]): PurchaseSummary {
  const landedUnitCosts = calculateLandedUnitCosts(shippingCost, lines);
  const products = lines.reduce((total, line) => total + lineSubtotal(line), 0);
  const units = lines.reduce((total, line) => total + line.quantity + line.freeQuantity, 0);
  return { landedUnitCosts, units, total: cents(products + shippingCost) };
}

/**
 * Diferencia entre lo pagado y el total (§4.10): 0 si cuadra, positiva si
 * falta pagar, negativa si se pagó de más.
 */
export function unpaidAmount(total: Cents, payments: readonly { readonly amount: Cents }[]): Cents {
  return cents(total - payments.reduce((paid, payment) => paid + payment.amount, 0));
}

/** Un lote de la compra al momento de anularla: cuánto entró y cuánto queda. */
export interface LotForVoid {
  readonly received: number;
  readonly remaining: number;
}

/**
 * Una compra solo se puede anular si todas sus unidades siguen en el stock
 * (§4.1): ninguna se vendió ni salió por otro motivo. Devuelve el motivo por el
 * que no se puede, o `null` si se puede.
 */
export function voidBlockReason(lots: readonly LotForVoid[]): string | null {
  const used = lots.reduce((total, lot) => total + Math.max(lot.received - lot.remaining, 0), 0);
  if (used === 0) return null;
  const units = used === 1 ? "1 unidad ya salió" : `${used} unidades ya salieron`;
  return `No se puede anular: ${units} del stock (venta u otro movimiento). Anula primero esos movimientos.`;
}

/** Lo que había puesto la tienda (Caja y Banco); lo de las socias vuelve como aporte anulado (§4.10). */
export function storePaidAmount(
  payments: readonly { readonly source: "account" | "partner"; readonly amount: Cents }[],
): Cents {
  return cents(
    payments.filter((payment) => payment.source === "account").reduce((total, payment) => total + payment.amount, 0),
  );
}
