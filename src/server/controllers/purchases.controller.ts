import "server-only";

import { notFound } from "next/navigation";

import {
  type PurchaseDetailDto,
  type PurchaseFormOptionsDto,
  type PurchaseListItemDto,
} from "@/server/dto/purchases.dto";
import { idSchema } from "@/server/dto/taxonomy.dto";
import { NotFoundError } from "@/server/errors/app-error";
import {
  toPurchaseDetailDto,
  toPurchaseFormOptionsDto,
  toPurchaseListItemDto,
} from "@/server/mappers/purchases.mapper";
import {
  getMoneyAccounts,
  getPurchase,
  getPurchaseFormOptions,
  getPurchases,
} from "@/server/services/purchases.service";
import { listSuppliers } from "@/server/services/suppliers.service";

import { requireAdmin } from "./session.controller";

/** Lecturas de las pantallas de compras (el registro está en `purchases.actions.ts`). */

export async function loadPurchases(): Promise<PurchaseListItemDto[]> {
  await requireAdmin();
  return (await getPurchases()).map(toPurchaseListItemDto);
}

/** Ficha de una compra. Un id inválido o inexistente muestra la página "no encontrado". */
export async function loadPurchase(id: string): Promise<PurchaseDetailDto> {
  await requireAdmin();
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) notFound();
  try {
    return toPurchaseDetailDto(await getPurchase(parsed.data));
  } catch (error: unknown) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}

export async function loadPurchaseFormOptions(): Promise<PurchaseFormOptionsDto> {
  await requireAdmin();
  const [suppliers, { variants, payers }] = await Promise.all([listSuppliers(), getPurchaseFormOptions()]);
  return toPurchaseFormOptionsDto(suppliers, variants, payers);
}

/** Caja y Banco, para elegir a dónde vuelve el dinero al anular. */
export async function loadMoneyAccounts(): Promise<{ id: string; name: string }[]> {
  await requireAdmin();
  return (await getMoneyAccounts()).map(({ id, name }) => ({ id, name }));
}
