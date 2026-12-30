import "server-only";

import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { type Database } from "@/db/client";
import {
  brands,
  capitalMovements,
  lots,
  moneyAccounts,
  moneyMovements,
  partners,
  productVariants,
  products,
  purchasePayments,
  purchases,
  stockMovements,
  suppliers,
} from "@/db/schema";
import { type VariantColor } from "@/domain/variant-color";
import { createLogger } from "@/server/logger/logger";

import { firstOrThrow, withDatabaseErrors } from "./database-errors";

/**
 * Compras (§3.3): cabecera, lotes, pagos y los movimientos que generan en el
 * stock, en Caja/Banco y en el capital de las socias (§4.10). Solo se
 * insertan; una compra se anula, no se borra. Patrón: **Repositorio / DAO**.
 * Los montos van en el formato de la base ("289.90").
 */

const logger = createLogger("repository:purchases");

const run = <T>(operation: string, query: () => Promise<T>): Promise<T> =>
  withDatabaseErrors({ logger, table: "purchases", operation, conflictMessage: "La compra ya existe." }, query);

// ── Escritura ────────────────────────────────────────────────────────────────

export interface PurchaseHeaderValues {
  readonly supplierId: string;
  readonly purchaseDate: string;
  readonly invoiceNumber: string | null;
  readonly shippingCostBs: string;
  readonly notes: string | null;
  readonly createdBy: string | null;
}

export async function insertPurchase(db: Database, values: PurchaseHeaderValues): Promise<string> {
  const rows = await run("insert", () => db.insert(purchases).values(values).returning({ id: purchases.id }));
  return firstOrThrow(rows, "purchases").id;
}

export interface LotValues {
  readonly purchaseId: string;
  readonly variantId: string;
  readonly quantity: number;
  readonly freeQuantity: number;
  readonly isGift: boolean;
  readonly unitPriceBs: string;
  readonly landedUnitCostBs: string;
  readonly lotCode: string | null;
  readonly expiresOn: string | null;
}

/** Crea el lote y su entrada de stock (pagadas + regalo del mismo producto). */
export async function insertLotWithStock(db: Database, values: LotValues, createdBy: string | null): Promise<string> {
  return run("insertLot", async () => {
    const rows = await db.insert(lots).values(values).returning({ id: lots.id });
    const lotId = firstOrThrow(rows, "lots").id;
    await db.insert(stockMovements).values({
      variantId: values.variantId,
      lotId,
      quantity: values.quantity + values.freeQuantity,
      type: "purchase",
      purchaseId: values.purchaseId,
      createdBy,
    });
    return lotId;
  });
}

/** Pago desde Caja o Banco: línea de pago y egreso de la cuenta. */
export async function insertAccountPayment(
  db: Database,
  payment: { purchaseId: string; accountId: string; amountBs: string; createdBy: string | null },
): Promise<void> {
  await run("insertAccountPayment", async () => {
    await db.insert(purchasePayments).values({
      purchaseId: payment.purchaseId,
      source: "account",
      accountId: payment.accountId,
      amountBs: payment.amountBs,
    });
    await db.insert(moneyMovements).values({
      accountId: payment.accountId,
      amountBs: `-${payment.amountBs}`,
      type: "purchase",
      purchaseId: payment.purchaseId,
      createdBy: payment.createdBy,
    });
  });
}

/** Pago de una socia con su dinero: línea de pago y aporte de capital a su nombre (§4.10). */
export async function insertPartnerPayment(
  db: Database,
  payment: { purchaseId: string; partnerId: string; amountBs: string; createdBy: string | null },
): Promise<void> {
  await run("insertPartnerPayment", async () => {
    await db.insert(purchasePayments).values({
      purchaseId: payment.purchaseId,
      source: "partner",
      partnerId: payment.partnerId,
      amountBs: payment.amountBs,
    });
    await db.insert(capitalMovements).values({
      partnerId: payment.partnerId,
      type: "contribution",
      amountBs: payment.amountBs,
      purchaseId: payment.purchaseId,
      note: "Aporte al pagar una compra",
      createdBy: payment.createdBy,
    });
  });
}

// ── Lectura para el formulario ───────────────────────────────────────────────

export interface PayerRow {
  readonly id: string;
  readonly name: string;
  readonly source: "account" | "partner";
}

/** Con qué dinero se puede pagar: Caja y Banco, y las socias activas. */
export async function listPayers(db: Database): Promise<PayerRow[]> {
  return run("listPayers", async () => {
    const accounts = await db
      .select({ id: moneyAccounts.id, name: moneyAccounts.name })
      .from(moneyAccounts)
      .where(eq(moneyAccounts.active, true))
      .orderBy(asc(moneyAccounts.name));
    const owners = await db
      .select({ id: partners.id, name: partners.name })
      .from(partners)
      .where(eq(partners.active, true))
      .orderBy(asc(partners.name));
    return [
      ...accounts.map((row) => ({ ...row, source: "account" as const })),
      ...owners.map((row) => ({ ...row, source: "partner" as const })),
    ];
  });
}

export interface PurchasableVariantRow {
  readonly id: string;
  readonly sku: string;
  readonly productName: string;
  readonly brandName: string;
  readonly color: VariantColor | null;
  readonly shade: string | null;
  readonly presentation: string | null;
}

const variantColumns = {
  id: productVariants.id,
  sku: productVariants.sku,
  productName: products.name,
  brandName: brands.name,
  color: productVariants.color,
  shade: productVariants.shade,
  presentation: productVariants.presentation,
};

/** Variantes que se pueden comprar (ni ellas ni su producto archivados), por marca y producto. */
export function listPurchasableVariants(db: Database, ids?: readonly string[]): Promise<PurchasableVariantRow[]> {
  return run("listPurchasableVariants", () =>
    db
      .select(variantColumns)
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .innerJoin(brands, eq(brands.id, products.brandId))
      .where(
        and(
          isNull(productVariants.archivedAt),
          isNull(products.archivedAt),
          ids ? inArray(productVariants.id, [...ids]) : undefined,
        ),
      )
      .orderBy(asc(brands.name), asc(products.name), asc(productVariants.sku)),
  );
}

// ── Lectura de compras ───────────────────────────────────────────────────────

export interface PurchaseListRow {
  readonly id: string;
  readonly purchaseDate: string;
  /** `null` en el inventario inicial, que no tiene proveedor. */
  readonly supplierName: string | null;
  readonly invoiceNumber: string | null;
  readonly status: "registered" | "voided";
  readonly units: number;
  readonly totalBs: string;
}

/** Productos (pagadas × precio) + envío, como texto de la base. */
const purchaseTotal = sql<string>`(${purchases.shippingCostBs} + COALESCE(SUM(${lots.quantity} * ${lots.unitPriceBs}), 0))::numeric(12, 2)::text`;
const purchaseUnits = sql<number>`COALESCE(SUM(${lots.quantity} + ${lots.freeQuantity}), 0)::integer`;

/** Compras, de la más reciente a la más antigua. */
export function listPurchases(db: Database): Promise<PurchaseListRow[]> {
  return run("list", () =>
    db
      .select({
        id: purchases.id,
        purchaseDate: purchases.purchaseDate,
        supplierName: suppliers.name,
        invoiceNumber: purchases.invoiceNumber,
        status: purchases.status,
        units: purchaseUnits,
        totalBs: purchaseTotal,
      })
      .from(purchases)
      .leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .leftJoin(lots, eq(lots.purchaseId, purchases.id))
      .groupBy(purchases.id, suppliers.name)
      .orderBy(desc(purchases.purchaseDate), desc(purchases.createdAt)),
  );
}

interface PurchaseDetailRow extends PurchaseListRow {
  readonly supplierId: string | null;
  readonly shippingCostBs: string;
  readonly notes: string | null;
  readonly voidReason: string | null;
  readonly voidComment: string | null;
  readonly refundAccountName: string | null;
  readonly createdAt: Date;
}

interface PurchaseLotRow extends Omit<PurchasableVariantRow, "id"> {
  readonly id: string;
  readonly variantId: string;
  readonly productId: string;
  readonly quantity: number;
  readonly freeQuantity: number;
  readonly isGift: boolean;
  readonly unitPriceBs: string;
  readonly landedUnitCostBs: string;
  readonly lotCode: string | null;
  readonly expiresOn: string | null;
  /** Unidades de este lote que siguen en el stock. */
  readonly remaining: number;
}

interface PurchasePaymentRow {
  readonly source: "account" | "partner";
  readonly payerName: string;
  readonly amountBs: string;
}

export interface PurchaseDetail {
  readonly header: PurchaseDetailRow;
  readonly lots: PurchaseLotRow[];
  readonly payments: PurchasePaymentRow[];
}

function findPurchaseLots(db: Database, id: string): Promise<PurchaseLotRow[]> {
  return db
    .select({
      ...variantColumns,
      id: lots.id,
      variantId: lots.variantId,
      productId: products.id,
      quantity: lots.quantity,
      freeQuantity: lots.freeQuantity,
      isGift: lots.isGift,
      unitPriceBs: lots.unitPriceBs,
      landedUnitCostBs: lots.landedUnitCostBs,
      lotCode: lots.lotCode,
      expiresOn: lots.expiresOn,
      remaining: sql<number>`(SELECT COALESCE(SUM(sm.quantity), 0)::integer FROM ${stockMovements} sm WHERE sm.lot_id = ${lots.id})`,
    })
    .from(lots)
    .innerJoin(productVariants, eq(productVariants.id, lots.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .innerJoin(brands, eq(brands.id, products.brandId))
    .where(eq(lots.purchaseId, id))
    .orderBy(asc(brands.name), asc(products.name), asc(productVariants.sku), asc(lots.expiresOn));
}

function findPurchasePayments(db: Database, id: string): Promise<PurchasePaymentRow[]> {
  return db
    .select({
      source: purchasePayments.source,
      payerName: sql<string>`COALESCE(${moneyAccounts.name}, ${partners.name})`,
      amountBs: purchasePayments.amountBs,
    })
    .from(purchasePayments)
    .leftJoin(moneyAccounts, eq(moneyAccounts.id, purchasePayments.accountId))
    .leftJoin(partners, eq(partners.id, purchasePayments.partnerId))
    .where(eq(purchasePayments.purchaseId, id))
    .orderBy(asc(purchasePayments.source), desc(purchasePayments.amountBs));
}

/** Una compra con sus lotes y pagos, o `null` si no existe. */
export async function findPurchaseDetail(db: Database, id: string): Promise<PurchaseDetail | null> {
  return run("findDetail", async () => {
    const headers = await db
      .select({
        id: purchases.id,
        purchaseDate: purchases.purchaseDate,
        supplierId: purchases.supplierId,
        supplierName: suppliers.name,
        invoiceNumber: purchases.invoiceNumber,
        status: purchases.status,
        units: purchaseUnits,
        totalBs: purchaseTotal,
        shippingCostBs: purchases.shippingCostBs,
        notes: purchases.notes,
        voidReason: purchases.voidReason,
        voidComment: purchases.voidComment,
        refundAccountName: moneyAccounts.name,
        createdAt: purchases.createdAt,
      })
      .from(purchases)
      .leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
      .leftJoin(lots, eq(lots.purchaseId, purchases.id))
      .leftJoin(moneyAccounts, eq(moneyAccounts.id, purchases.refundAccountId))
      .where(eq(purchases.id, id))
      .groupBy(purchases.id, suppliers.name, moneyAccounts.name);
    const header = headers[0];
    if (!header) return null;

    return { header, lots: await findPurchaseLots(db, id), payments: await findPurchasePayments(db, id) };
  });
}

// ── Anulación ────────────────────────────────────────────────────────────────

export interface PurchaseForVoid {
  readonly status: "registered" | "voided";
  readonly lots: readonly {
    readonly id: string;
    readonly variantId: string;
    readonly received: number;
    readonly remaining: number;
  }[];
  readonly payments: readonly { readonly source: "account" | "partner"; readonly amountBs: string }[];
}

/**
 * Lee la compra para anularla y **bloquea** la compra y sus lotes hasta el fin
 * de la transacción: así una venta simultánea no puede tomar esas unidades.
 */
export async function lockPurchaseForVoid(db: Database, id: string): Promise<PurchaseForVoid | null> {
  return run("lockForVoid", async () => {
    const headers = await db
      .select({ status: purchases.status })
      .from(purchases)
      .where(eq(purchases.id, id))
      .for("update");
    const header = headers[0];
    if (!header) return null;
    // FOR UPDATE no se puede usar con GROUP BY: primero se bloquean los lotes y después se suman sus movimientos.
    await db.select({ id: lots.id }).from(lots).where(eq(lots.purchaseId, id)).for("update");
    const lotRows = await db
      .select({
        id: lots.id,
        variantId: lots.variantId,
        received: sql<number>`(${lots.quantity} + ${lots.freeQuantity})::integer`,
        remaining: sql<number>`COALESCE(SUM(${stockMovements.quantity}), 0)::integer`,
      })
      .from(lots)
      .leftJoin(stockMovements, eq(stockMovements.lotId, lots.id))
      .where(eq(lots.purchaseId, id))
      .groupBy(lots.id);
    const payments = await db
      .select({ source: purchasePayments.source, amountBs: purchasePayments.amountBs })
      .from(purchasePayments)
      .where(eq(purchasePayments.purchaseId, id));
    return { status: header.status, lots: lotRows, payments };
  });
}

export interface VoidValues {
  readonly reason: "not_arrived" | "entry_error" | "other";
  readonly comment: string | null;
  readonly refundAccountId: string | null;
  /** Lo que había puesto la tienda; vuelve a `refundAccountId`. "0.00" si no puso nada. */
  readonly refundBs: string;
  readonly createdBy: string | null;
}

/**
 * Anula la compra: saca del stock sus unidades, devuelve a la cuenta elegida
 * lo que puso la tienda y anula los aportes de las socias (§4.1, §4.10).
 */
export async function voidPurchaseRecords(
  db: Database,
  id: string,
  lotsToRemove: PurchaseForVoid["lots"],
  values: VoidValues,
): Promise<void> {
  await run("void", async () => {
    const now = new Date();
    await db
      .update(purchases)
      .set({
        status: "voided",
        voidedAt: now,
        voidReason: values.reason,
        voidComment: values.comment,
        refundAccountId: values.refundAccountId,
      })
      .where(eq(purchases.id, id));
    for (const lot of lotsToRemove) {
      if (lot.remaining === 0) continue;
      await db.insert(stockMovements).values({
        variantId: lot.variantId,
        lotId: lot.id,
        quantity: -lot.remaining,
        type: "purchase_void",
        purchaseId: id,
        createdBy: values.createdBy,
      });
    }
    if (values.refundAccountId && values.refundBs !== "0.00") {
      await db.insert(moneyMovements).values({
        accountId: values.refundAccountId,
        amountBs: values.refundBs,
        type: "purchase_void",
        purchaseId: id,
        note: "Devolución de una compra anulada",
        createdBy: values.createdBy,
      });
    }
    await db
      .update(capitalMovements)
      .set({ status: "voided", voidedAt: now })
      .where(and(eq(capitalMovements.purchaseId, id), eq(capitalMovements.status, "active")));
  });
}
