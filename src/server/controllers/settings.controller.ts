import "server-only";

import { type StoreMarginDto } from "@/server/dto/settings.dto";
import { getStoreMargin } from "@/server/services/pricing.service";

import { requireAdmin } from "./session.controller";

/** Lecturas de Configuración (las escrituras están en `settings.actions.ts`). */

export async function loadStoreMargin(): Promise<StoreMarginDto> {
  await requireAdmin();
  return getStoreMargin();
}
