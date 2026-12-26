"use server";

import { refresh } from "next/cache";

import { supplierInputSchema, updateSupplierSchema } from "@/server/dto/suppliers.dto";
import { idSchema } from "@/server/dto/taxonomy.dto";
import { parseOrThrow } from "@/server/dto/validation";
import { createLogger } from "@/server/logger/logger";
import * as suppliersService from "@/server/services/suppliers.service";

import { type ActionResult, runAction } from "./action-result";
import { requireAdminSession } from "./session.controller";

/**
 * Acciones de "Proveedores". Cada una: verifica la sesión → valida la entrada →
 * llama al servicio → refresca la pantalla (guía de backend §3).
 */

const logger = createLogger("controller:suppliers");

function runMutation(name: string, operation: () => Promise<unknown>): Promise<ActionResult<null>> {
  return runAction(logger, name, async () => {
    await requireAdminSession();
    await operation();
    refresh();
    return null;
  });
}

export async function createSupplierAction(input: unknown): Promise<ActionResult<null>> {
  return runMutation("createSupplier", () => suppliersService.createSupplier(parseOrThrow(supplierInputSchema, input)));
}

export async function updateSupplierAction(input: unknown): Promise<ActionResult<null>> {
  return runMutation("updateSupplier", () => {
    const { id, ...data } = parseOrThrow(updateSupplierSchema, input);
    return suppliersService.editSupplier(id, data);
  });
}

export async function archiveSupplierAction(id: unknown): Promise<ActionResult<null>> {
  return runMutation("archiveSupplier", () => suppliersService.archiveSupplier(parseOrThrow(idSchema, id)));
}

export async function restoreSupplierAction(id: unknown): Promise<ActionResult<null>> {
  return runMutation("restoreSupplier", () => suppliersService.restoreSupplier(parseOrThrow(idSchema, id)));
}
