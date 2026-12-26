import "server-only";

import { type Database, getDb } from "@/db/client";
import { parseDbMoney, toDbMoney } from "@/domain/money";
import { type StoreMarginDto, type StoreMarginInput } from "@/server/dto/settings.dto";
import { NotFoundError } from "@/server/errors/app-error";
import { createLogger } from "@/server/logger/logger";
import { findPricesBelowMinimum, raiseVariantPrice } from "@/server/repositories/price-changes.repository";
import { findStoreMargin, updateStoreMargin } from "@/server/repositories/settings.repository";

/**
 * Margen mínimo de la tienda y subida automática de precios (§4.5–§4.6).
 * Los precios nunca bajan solos: solo suben al mínimo, con aviso para revisar.
 */

const logger = createLogger("service:pricing");

const settingsMissing = (): NotFoundError => new NotFoundError("Todavía no existe la configuración de la tienda.");

export async function getStoreMargin(db: Database = getDb()): Promise<StoreMarginDto> {
  const row = await findStoreMargin(db);
  if (!row) throw settingsMissing();
  return { mode: row.mode, pct: row.pct, fixedCents: parseDbMoney(row.fixedBs) };
}

/**
 * Sube al mínimo cada precio que quedó por debajo (por ejemplo, después de
 * cambiar el margen o de registrar una compra). Devuelve cuántos subieron.
 */
export async function raisePricesBelowMinimum(
  reason: "auto_cost" | "auto_margin",
  createdBy: string | null,
  db: Database = getDb(),
): Promise<number> {
  const below = await findPricesBelowMinimum(db);
  for (const row of below) await raiseVariantPrice(db, { ...row, reason, createdBy });
  if (below.length > 0) logger.info("Precios subidos al mínimo", { reason, count: below.length });
  return below.length;
}

/**
 * Guarda el margen de la tienda y sube los precios que quedaron por debajo del
 * nuevo mínimo, todo junto: si algo falla, no cambia nada.
 */
export async function changeStoreMargin(
  input: StoreMarginInput,
  createdBy: string | null,
  db: Database = getDb(),
): Promise<{ readonly raised: number }> {
  return db.transaction(async (tx) => {
    // Los campos que el modo no usa conservan su valor guardado (por si se vuelve a ese modo).
    const current = await findStoreMargin(tx);
    if (!current) throw settingsMissing();
    const saved = await updateStoreMargin(tx, {
      mode: input.mode,
      pct: input.pct ?? current.pct,
      fixedBs: input.fixed === null ? current.fixedBs : toDbMoney(input.fixed),
    });
    if (!saved) throw settingsMissing();
    const raised = await raisePricesBelowMinimum("auto_margin", createdBy, tx);
    logger.info("Margen de la tienda actualizado", { mode: input.mode, raised });
    return { raised };
  });
}
