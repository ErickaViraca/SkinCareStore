import "server-only";

import { and, eq, isNotNull, isNull, lt } from "drizzle-orm";

import { type Database } from "@/db/client";
import { priceChanges, productVariants, variantPricingView } from "@/db/schema";
import { createLogger } from "@/server/logger/logger";

import { withDatabaseErrors } from "./database-errors";

/**
 * Subida automática de precios (§4.6): variantes cuyo precio quedó bajo el
 * precio mínimo y su historial en `price_changes`. Patrón: **Repositorio / DAO**.
 */

const logger = createLogger("repository:price-changes");

const run = <T>(operation: string, query: () => Promise<T>): Promise<T> =>
  withDatabaseErrors({ logger, table: "price_changes", operation, conflictMessage: "Conflicto de precios." }, query);

export interface PriceBelowMinimumRow {
  readonly variantId: string;
  /** Como en la base: "280.00". */
  readonly salePriceBs: string;
  readonly minimumPriceBs: string;
}

/** Variantes activas con precio de venta menor a su precio mínimo. */
export async function findPricesBelowMinimum(db: Database): Promise<PriceBelowMinimumRow[]> {
  const rows = await run("findBelowMinimum", () =>
    db
      .select({
        variantId: productVariants.id,
        salePriceBs: productVariants.salePriceBs,
        minimumPriceBs: variantPricingView.minimumPriceBs,
      })
      .from(productVariants)
      .innerJoin(variantPricingView, eq(variantPricingView.variantId, productVariants.id))
      .where(
        and(
          isNull(productVariants.archivedAt),
          isNotNull(variantPricingView.minimumPriceBs),
          lt(productVariants.salePriceBs, variantPricingView.minimumPriceBs),
        ),
      ),
  );
  return rows.flatMap((row) => (row.minimumPriceBs === null ? [] : [{ ...row, minimumPriceBs: row.minimumPriceBs }]));
}

/** Sube el precio al mínimo, deja el aviso "subido solo" y lo anota en el historial. */
export async function raiseVariantPrice(
  db: Database,
  change: PriceBelowMinimumRow & { readonly reason: "auto_cost" | "auto_margin"; readonly createdBy: string | null },
): Promise<void> {
  await run("raise", async () => {
    await db
      .update(productVariants)
      .set({ salePriceBs: change.minimumPriceBs, priceAutoRaisedAt: new Date(), updatedAt: new Date() })
      .where(eq(productVariants.id, change.variantId));
    await db.insert(priceChanges).values({
      variantId: change.variantId,
      oldPriceBs: change.salePriceBs,
      newPriceBs: change.minimumPriceBs,
      reason: change.reason,
      createdBy: change.createdBy,
    });
  });
}
