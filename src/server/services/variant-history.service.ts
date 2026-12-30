import "server-only";

import { type Database, getDb } from "@/db/client";
import { type StoreMarginDto } from "@/server/dto/settings.dto";
import {
  type PriceChangeRow,
  type StockMovementRow,
  type VariantLotRow,
  listProductLots,
  listProductMovements,
  listProductPriceChanges,
} from "@/server/repositories/variant-history.repository";

import { getStoreMargin } from "./pricing.service";

export interface ProductHistory {
  readonly storeMargin: StoreMarginDto;
  readonly lots: VariantLotRow[];
  readonly movements: StockMovementRow[];
  readonly priceChanges: PriceChangeRow[];
}

/** Lotes, movimientos de stock y cambios de precio de las variantes de un producto. */
export async function getProductHistory(productId: string, db: Database = getDb()): Promise<ProductHistory> {
  const [storeMargin, lots, movements, priceChanges] = await Promise.all([
    getStoreMargin(db),
    listProductLots(db, productId),
    listProductMovements(db, productId),
    listProductPriceChanges(db, productId),
  ]);
  return { storeMargin, lots, movements, priceChanges };
}
