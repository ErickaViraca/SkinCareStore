"use server";

import { refresh } from "next/cache";

import { parseOrThrow } from "@/server/dto/validation";
import { storeMarginSchema } from "@/server/dto/settings.dto";
import { createLogger } from "@/server/logger/logger";
import * as pricingService from "@/server/services/pricing.service";

import { type ActionResult, runAction } from "./action-result";
import { requireAdminSession } from "./session.controller";

/** Acciones de Configuración: verifican la sesión → validan → llaman al servicio → refrescan. */

const logger = createLogger("controller:settings");

/** Guarda el margen mínimo de la tienda. Devuelve cuántos precios subieron al nuevo mínimo. */
export async function updateStoreMarginAction(input: unknown): Promise<ActionResult<{ raised: number }>> {
  return runAction(logger, "updateStoreMargin", async () => {
    const admin = await requireAdminSession();
    const result = await pricingService.changeStoreMargin(parseOrThrow(storeMarginSchema, input), admin.id);
    refresh();
    return result;
  });
}
