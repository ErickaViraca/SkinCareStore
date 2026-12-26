"use server";

import { refresh } from "next/cache";

import { registerPurchaseSchema, voidPurchaseSchema } from "@/server/dto/purchases.dto";
import { parseOrThrow } from "@/server/dto/validation";
import { createLogger } from "@/server/logger/logger";
import { type RegisteredPurchase, registerPurchase, voidPurchase } from "@/server/services/purchases.service";

import { type ActionResult, runAction } from "./action-result";
import { requireAdminSession } from "./session.controller";

/** Acciones de compras: verifica la sesión → valida → registra → refresca (guía de backend §3). */

const logger = createLogger("controller:purchases");

export async function registerPurchaseAction(input: unknown): Promise<ActionResult<RegisteredPurchase>> {
  return runAction(logger, "registerPurchase", async () => {
    const admin = await requireAdminSession();
    const purchase = await registerPurchase(parseOrThrow(registerPurchaseSchema, input), admin.id);
    refresh();
    return purchase;
  });
}

export async function voidPurchaseAction(input: unknown): Promise<ActionResult<null>> {
  return runAction(logger, "voidPurchase", async () => {
    const admin = await requireAdminSession();
    await voidPurchase(parseOrThrow(voidPurchaseSchema, input), admin.id);
    refresh();
    return null;
  });
}
