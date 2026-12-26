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
