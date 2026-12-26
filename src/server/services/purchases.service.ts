import "server-only";

import { type Database, getDb } from "@/db/client";
import { parseDbMoney, toDbMoney } from "@/domain/money";
import { storePaidAmount, summarizePurchase, voidBlockReason } from "@/domain/purchase";
import { type RegisterPurchaseInput, type VoidPurchaseInput } from "@/server/dto/purchases.dto";
import { BusinessRuleError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import { createLogger } from "@/server/logger/logger";
import {
  type PayerRow,
  type PurchasableVariantRow,
  type PurchaseDetail,
  type PurchaseListRow,
  findPurchaseDetail,
  insertAccountPayment,
  insertLotWithStock,
  insertPartnerPayment,
  insertPurchase,
  listPayers,
  listPurchasableVariants,
  listPurchases,
  lockPurchaseForVoid,
  voidPurchaseRecords,
} from "@/server/repositories/purchases.repository";
import { findSupplierById } from "@/server/repositories/suppliers.repository";

import { raisePricesBelowMinimum } from "./pricing.service";

/**
 * Registro de compras (§3.3, §4.2, §4.10). Una compra crea, todo junto:
 * sus lotes con el costo real por unidad, la entrada de stock, el egreso de
 * Caja o Banco o el aporte de la socia que pagó, y la subida automática de los
 * precios que quedaron bajo el nuevo mínimo (§4.6). Si algo falla, no queda nada.
 */

const logger = createLogger("service:purchases");

export function getPurchases(db: Database = getDb()): Promise<PurchaseListRow[]> {
  return listPurchases(db);
}

export async function getPurchase(id: string, db: Database = getDb()): Promise<PurchaseDetail> {
  const detail = await findPurchaseDetail(db, id);
  if (!detail) throw new NotFoundError("La compra no existe.");
  return detail;
}

/** Lo que el formulario necesita: proveedores activos, variantes y con qué dinero se puede pagar. */
export async function getPurchaseFormOptions(
  db: Database = getDb(),
): Promise<{ readonly variants: PurchasableVariantRow[]; readonly payers: PayerRow[] }> {
  const [variants, payers] = await Promise.all([listPurchasableVariants(db), listPayers(db)]);
  return { variants, payers };
}

/** Caja y Banco: a dónde puede volver el dinero de una compra anulada. */
export async function getMoneyAccounts(db: Database = getDb()): Promise<PayerRow[]> {
  return (await listPayers(db)).filter((payer) => payer.source === "account");
}

export interface RegisteredPurchase {
  readonly id: string;
  /** Precios que subieron solos al nuevo mínimo. */
  readonly raised: number;
}

export async function registerPurchase(
  input: RegisterPurchaseInput,
  createdBy: string | null,
  db: Database = getDb(),
): Promise<RegisteredPurchase> {
  return db.transaction(async (tx) => {
    await assertReferences(tx, input);
    const { landedUnitCosts } = summarizePurchase(input.shipping, input.lines);

    const purchaseId = await insertPurchase(tx, {
      supplierId: input.supplierId,
      purchaseDate: input.purchaseDate,
      invoiceNumber: input.invoiceNumber,
      shippingCostBs: toDbMoney(input.shipping),
      notes: input.notes,
      createdBy,
    });
    for (const [index, line] of input.lines.entries()) {
      const landed = landedUnitCosts[index];
      if (landed === undefined) throw new Error("Falta el costo real de una línea.");
      await insertLotWithStock(
        tx,
        {
          purchaseId,
          variantId: line.variantId,
          quantity: line.quantity,
          freeQuantity: line.freeQuantity,
          isGift: line.isGift,
          unitPriceBs: toDbMoney(line.unitPrice),
          landedUnitCostBs: toDbMoney(landed),
          lotCode: line.lotCode,
          expiresOn: line.expiresOn,
        },
        createdBy,
      );
    }
    for (const payment of input.payments) {
      const values = { purchaseId, amountBs: toDbMoney(payment.amount), createdBy };
      await (payment.source === "account"
        ? insertAccountPayment(tx, { ...values, accountId: payment.payerId })
        : insertPartnerPayment(tx, { ...values, partnerId: payment.payerId }));
    }

    const raised = await raisePricesBelowMinimum("auto_cost", createdBy, tx);
    logger.info("Compra registrada", { purchaseId, lines: input.lines.length, raised });
    return { id: purchaseId, raised };
  });
}

/** El proveedor está activo, las variantes se pueden comprar y cada pago apunta a una cuenta o socia activa. */
async function assertReferences(db: Database, input: RegisterPurchaseInput): Promise<void> {
  const supplier = await findSupplierById(db, input.supplierId);
  if (!supplier) throw new ValidationError("Revisa los datos marcados.", { supplierId: "El proveedor no existe." });
  if (!supplier.active) {
    throw new BusinessRuleError(`${supplier.name} está archivado. Reactívalo para registrarle compras.`);
  }

  const wanted = [...new Set(input.lines.map((line) => line.variantId))];
  const found = new Set((await listPurchasableVariants(db, wanted)).map((variant) => variant.id));
  const fieldErrors: Record<string, string> = {};
  input.lines.forEach((line, index) => {
    if (!found.has(line.variantId))
      fieldErrors[`lines.${index}.variantId`] = "Ese producto ya no existe o está archivado.";
  });

  const payers = await listPayers(db);
  input.payments.forEach((payment, index) => {
    const ok = payers.some((payer) => payer.id === payment.payerId && payer.source === payment.source);
    if (!ok) fieldErrors[`payments.${index}.payerId`] = "Esa cuenta o socia no existe o está inactiva.";
  });
  if (Object.keys(fieldErrors).length > 0) throw new ValidationError("Revisa los datos marcados.", fieldErrors);
}

/**
 * Anula una compra (§4.1, decisión 49): solo si todas sus unidades siguen en
 * el stock. Saca esas unidades, devuelve a la cuenta elegida (Caja o Banco) lo
 * que había puesto la tienda y anula los aportes de las socias. Los precios no
 * bajan solos.
 */
export async function voidPurchase(
  input: VoidPurchaseInput,
  createdBy: string | null,
  db: Database = getDb(),
): Promise<void> {
  await db.transaction(async (tx) => {
    const purchase = await lockPurchaseForVoid(tx, input.id);
    if (!purchase) throw new NotFoundError("La compra no existe.");
    if (purchase.status === "voided") throw new BusinessRuleError("Esta compra ya está anulada.");
    const blocked = voidBlockReason(purchase.lots);
    if (blocked) throw new BusinessRuleError(blocked);

    const refund = storePaidAmount(
      purchase.payments.map((p) => ({ source: p.source, amount: parseDbMoney(p.amountBs) })),
    );
    if (refund > 0) await assertRefundAccount(tx, input.refundAccountId);
    await voidPurchaseRecords(tx, input.id, purchase.lots, {
      reason: input.reason,
      comment: input.comment,
      refundAccountId: refund > 0 ? input.refundAccountId : null,
      refundBs: toDbMoney(refund),
      createdBy,
    });
    logger.info("Compra anulada", { purchaseId: input.id, reason: input.reason });
  });
}

async function assertRefundAccount(db: Database, accountId: string | null): Promise<void> {
  const accounts = (await listPayers(db)).filter((payer) => payer.source === "account");
  if (!accounts.some((account) => account.id === accountId)) {
    throw new ValidationError("Revisa los datos marcados.", {
      refundAccountId: "Elige a qué cuenta vuelve el dinero.",
    });
  }
}
