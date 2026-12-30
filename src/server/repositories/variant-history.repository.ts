import "server-only";

import { asc, desc, eq, sql } from "drizzle-orm";

import { type Database } from "@/db/client";
import { adminUsers, lots, priceChanges, productVariants, purchases, stockMovements, suppliers } from "@/db/schema";
import { createLogger } from "@/server/logger/logger";

import { withDatabaseErrors } from "./database-errors";

/**
 * Lo que la ficha del producto muestra de cada variante (§5 de pantallas,
 * etapa 4a.4): sus lotes con lo que queda, sus movimientos de stock y sus
 * cambios de precio. Solo lectura. Patrón: **Repositorio / DAO**.
 */

const logger = createLogger("repository:variant-history");

const run = <T>(operation: string, query: () => Promise<T>): Promise<T> =>
  withDatabaseErrors({ logger, table: "lots", operation, conflictMessage: "" }, query);

/** Hasta cuántos movimientos y cambios de precio se muestran por producto. */
const HISTORY_LIMIT = 300;

export interface VariantLotRow {
  readonly id: string;
  readonly variantId: string;
  readonly purchaseId: string;
  readonly purchaseDate: string;
  /** `null` en el inventario inicial. */
  readonly supplierName: string | null;
  readonly lotCode: string | null;
  readonly expiresOn: string | null;
  readonly isGift: boolean;
  readonly landedUnitCostBs: string;
  readonly received: number;
  readonly remaining: number;
}

/**
 * Lotes de las variantes del producto, de compras vigentes: primero los que
 * vencen antes (como se venden, §4.6), los sin vencimiento al final.
 */
export function listProductLots(db: Database, productId: string): Promise<VariantLotRow[]> {
  return run("listLots", () =>
    db
      .select({
        id: lots.id,
        variantId: lots.variantId,
        purchaseId: lots.purchaseId,
        purchaseDate: purchases.purchaseDate,
        supplierName: suppliers.name,
        lotCode: lots.lotCode,
        expiresOn: lots.expiresOn,
        isGift: lots.isGift,
        landedUnitCostBs: lots.landedUnitCostBs,
        received: sql<number>`(${lots.quantity} + ${lots.freeQuantity})::integer`,
        remaining: sql<number>`(SELECT COALESCE(SUM(sm.quantity), 0)::integer FROM ${stockMovements} sm WHERE sm.lot_id = ${lots.id})`,
      })
      .from(lots)
      .innerJoin(productVariants, eq(productVariants.id, lots.variantId))
      .innerJoin(purchases, eq(purchases.id, lots.purchaseId))
      .leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .where(sql`${productVariants.productId} = ${productId} AND ${purchases.status} = 'registered'`)
      .orderBy(sql`${lots.expiresOn} ASC NULLS LAST`, asc(purchases.purchaseDate), asc(lots.createdAt)),
  );
}

export interface StockMovementRow {
  readonly id: string;
  readonly variantId: string;
  readonly type: (typeof stockMovements.$inferSelect)["type"];
  readonly quantity: number;
  readonly reason: string | null;
  readonly purchaseId: string | null;
  readonly supplierName: string | null;
  readonly createdAt: Date;
}

/** Movimientos de stock de las variantes del producto, del más reciente al más antiguo. */
export function listProductMovements(db: Database, productId: string): Promise<StockMovementRow[]> {
  return run("listMovements", () =>
    db
      .select({
        id: stockMovements.id,
        variantId: stockMovements.variantId,
        type: stockMovements.type,
        quantity: stockMovements.quantity,
        reason: stockMovements.reason,
        purchaseId: stockMovements.purchaseId,
        supplierName: suppliers.name,
        createdAt: stockMovements.createdAt,
      })
      .from(stockMovements)
      .innerJoin(productVariants, eq(productVariants.id, stockMovements.variantId))
      .leftJoin(purchases, eq(purchases.id, stockMovements.purchaseId))
      .leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .where(eq(productVariants.productId, productId))
      .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
      .limit(HISTORY_LIMIT),
  );
}

export interface PriceChangeRow {
  readonly id: string;
  readonly variantId: string;
  readonly oldPriceBs: string;
  readonly newPriceBs: string;
  readonly reason: (typeof priceChanges.$inferSelect)["reason"];
  readonly createdByName: string | null;
  readonly createdAt: Date;
}

/** Cambios de precio de las variantes del producto, del más reciente al más antiguo. */
export function listProductPriceChanges(db: Database, productId: string): Promise<PriceChangeRow[]> {
  return run("listPriceChanges", () =>
    db
      .select({
        id: priceChanges.id,
        variantId: priceChanges.variantId,
        oldPriceBs: priceChanges.oldPriceBs,
        newPriceBs: priceChanges.newPriceBs,
        reason: priceChanges.reason,
        createdByName: adminUsers.name,
        createdAt: priceChanges.createdAt,
      })
      .from(priceChanges)
      .innerJoin(productVariants, eq(productVariants.id, priceChanges.variantId))
      .leftJoin(adminUsers, eq(adminUsers.id, priceChanges.createdBy))
      .where(eq(productVariants.productId, productId))
      .orderBy(desc(priceChanges.createdAt), desc(priceChanges.id))
      .limit(HISTORY_LIMIT),
  );
}
