import { variantLabel } from "@/components/products/variants-section";
import { type VariantColor } from "@/domain/variant-color";

/** Lo que el formulario de compra ofrece para elegir (coincide con el DTO del servidor). */

export interface VariantOption {
  readonly id: string;
  readonly sku: string;
  readonly productName: string;
  readonly brandName: string;
  readonly color: VariantColor | null;
  readonly shade: string | null;
  readonly presentation: string | null;
}

export interface PayerOption {
  readonly id: string;
  readonly name: string;
  readonly source: "account" | "partner";
}

export interface PurchaseFormOptions {
  readonly suppliers: readonly { readonly id: string; readonly name: string }[];
  readonly variants: readonly VariantOption[];
  readonly payers: readonly PayerOption[];
}

/** "ISDIN · Fotoprotector Fusion Water — 50 ml". */
export function variantOptionLabel(variant: VariantOption): string {
  return `${variant.brandName} · ${variant.productName} — ${variantLabel(variant)}`;
}

/** Valor del selector de pago: "account:<id>" o "partner:<id>". */
export const payerValue = (payer: PayerOption): string => `${payer.source}:${payer.id}`;

/** "Banco", "Caja", "Vanessa (aporte de capital)". */
export const payerLabel = (payer: PayerOption): string =>
  payer.source === "partner" ? `${payer.name} (aporte de capital)` : payer.name;
