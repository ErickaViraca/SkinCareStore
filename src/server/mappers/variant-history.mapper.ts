import "server-only";

import { parseDbMoney } from "@/domain/money";
import { todayInBolivia } from "@/lib/dates";
import {
  type PriceChangeDto,
  type ProductHistoryDto,
  type StockMovementDto,
  type VariantLotDto,
} from "@/server/dto/variant-history.dto";
import { type ProductHistory } from "@/server/services/variant-history.service";

interface MutableHistory {
  readonly lots: VariantLotDto[];
  readonly movements: StockMovementDto[];
  readonly priceChanges: PriceChangeDto[];
}

/** Filas de la base → historial de cada variante, agrupado por su id. */
export function toProductHistoryDto(history: ProductHistory, today: string = todayInBolivia()): ProductHistoryDto {
  const variants: Record<string, MutableHistory> = {};
  const of = (variantId: string): MutableHistory =>
    (variants[variantId] ??= { lots: [], movements: [], priceChanges: [] });

  for (const lot of history.lots) {
    of(lot.variantId).lots.push({
      id: lot.id,
      purchaseId: lot.purchaseId,
      purchaseDate: lot.purchaseDate,
      supplierName: lot.supplierName,
      lotCode: lot.lotCode,
      expiresOn: lot.expiresOn,
      expired: lot.expiresOn !== null && lot.expiresOn <= today,
      isGift: lot.isGift,
      costCents: parseDbMoney(lot.landedUnitCostBs),
      received: lot.received,
      remaining: lot.remaining,
    });
  }
  for (const movement of history.movements) {
    of(movement.variantId).movements.push({
      id: movement.id,
      type: movement.type,
      quantity: movement.quantity,
      reason: movement.reason,
      purchaseId: movement.purchaseId,
      supplierName: movement.supplierName,
      createdAt: movement.createdAt.toISOString(),
    });
  }
  for (const change of history.priceChanges) {
    of(change.variantId).priceChanges.push({
      id: change.id,
      oldCents: parseDbMoney(change.oldPriceBs),
      newCents: parseDbMoney(change.newPriceBs),
      reason: change.reason,
      createdByName: change.createdByName,
      createdAt: change.createdAt.toISOString(),
    });
  }
  return { storeMargin: history.storeMargin, variants };
}
