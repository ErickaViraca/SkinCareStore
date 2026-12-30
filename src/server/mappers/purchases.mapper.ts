import "server-only";

import { parseDbMoney } from "@/domain/money";
import { storePaidAmount, voidBlockReason } from "@/domain/purchase";
import {
  type PurchaseDetailDto,
  type PurchaseFormOptionsDto,
  type PurchaseListItemDto,
  VOID_REASONS,
} from "@/server/dto/purchases.dto";
import {
  type PayerRow,
  type PurchasableVariantRow,
  type PurchaseDetail,
  type PurchaseListRow,
} from "@/server/repositories/purchases.repository";
import { type SupplierListRow } from "@/server/repositories/suppliers.repository";

/** Filas de la base → lo que necesitan las pantallas de compras (montos en centavos). */

/** El inventario inicial no tiene proveedor (decisión 50): se muestra con este nombre. */
const INITIAL_INVENTORY_NAME = "Inventario inicial";

export function toPurchaseListItemDto(row: PurchaseListRow): PurchaseListItemDto {
  return {
    id: row.id,
    purchaseDate: row.purchaseDate,
    supplierName: row.supplierName ?? INITIAL_INVENTORY_NAME,
    invoiceNumber: row.invoiceNumber,
    voided: row.status === "voided",
    units: row.units,
    totalCents: parseDbMoney(row.totalBs),
  };
}

export function toPurchaseDetailDto({ header, lots, payments }: PurchaseDetail): PurchaseDetailDto {
  const paid = payments.map((payment) => ({ source: payment.source, amount: parseDbMoney(payment.amountBs) }));
  return {
    ...toPurchaseListItemDto(header),
    shippingCents: parseDbMoney(header.shippingCostBs),
    notes: header.notes,
    voidReason: VOID_REASONS.find((reason) => reason === header.voidReason) ?? null,
    voidComment: header.voidComment,
    refundAccountName: header.refundAccountName,
    storePaidCents: storePaidAmount(paid),
    voidBlockedReason:
      header.status === "voided"
        ? null
        : voidBlockReason(lots.map((lot) => ({ received: lot.quantity + lot.freeQuantity, remaining: lot.remaining }))),
    lots: lots.map((lot) => ({
      id: lot.id,
      productId: lot.productId,
      productName: lot.productName,
      brandName: lot.brandName,
      sku: lot.sku,
      color: lot.color,
      shade: lot.shade,
      presentation: lot.presentation,
      quantity: lot.quantity,
      freeQuantity: lot.freeQuantity,
      isGift: lot.isGift,
      unitPriceCents: parseDbMoney(lot.unitPriceBs),
      landedUnitCostCents: parseDbMoney(lot.landedUnitCostBs),
      lotCode: lot.lotCode,
      expiresOn: lot.expiresOn,
    })),
    payments: payments.map((payment) => ({
      source: payment.source,
      payerName: payment.payerName,
      amountCents: parseDbMoney(payment.amountBs),
    })),
  };
}

export function toPurchaseFormOptionsDto(
  suppliers: readonly SupplierListRow[],
  variants: readonly PurchasableVariantRow[],
  payers: readonly PayerRow[],
): PurchaseFormOptionsDto {
  return {
    suppliers: suppliers.filter((supplier) => supplier.active).map(({ id, name }) => ({ id, name })),
    variants: variants.map((variant) => ({ ...variant })),
    payers: payers.map((payer) => ({ ...payer })),
  };
}
