import "server-only";

import { parseDbMoney } from "@/domain/money";
import {
  type PurchaseDetailDto,
  type PurchaseFormOptionsDto,
  type PurchaseListItemDto,
} from "@/server/dto/purchases.dto";
import {
  type PayerRow,
  type PurchasableVariantRow,
  type PurchaseDetail,
  type PurchaseListRow,
} from "@/server/repositories/purchases.repository";
import { type SupplierListRow } from "@/server/repositories/suppliers.repository";

/** Filas de la base → lo que necesitan las pantallas de compras (montos en centavos). */

export function toPurchaseListItemDto(row: PurchaseListRow): PurchaseListItemDto {
  return {
    id: row.id,
    purchaseDate: row.purchaseDate,
    supplierName: row.supplierName,
    invoiceNumber: row.invoiceNumber,
    voided: row.status === "voided",
    units: row.units,
    totalCents: parseDbMoney(row.totalBs),
  };
}

export function toPurchaseDetailDto({ header, lots, payments }: PurchaseDetail): PurchaseDetailDto {
  return {
    ...toPurchaseListItemDto(header),
    shippingCents: parseDbMoney(header.shippingCostBs),
    notes: header.notes,
    voidReason: header.voidReason,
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
