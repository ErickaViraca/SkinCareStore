import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Cents, cents } from "@/domain/money";
import { type RegisterPurchaseInput } from "@/server/dto/purchases.dto";
import { BusinessRuleError, ValidationError } from "@/server/errors/app-error";
import {
  getPurchase,
  getPurchaseFormOptions,
  getPurchases,
  registerPurchase,
} from "@/server/services/purchases.service";

import { accountId, createProduct, createVariant, partnerId } from "../../helpers/fixtures";
import { type TestDatabase, createTestDatabase } from "../../helpers/pglite";

const line = (
  variantId: string,
  quantity: number,
  unitPrice: number,
  extra: Partial<RegisterPurchaseInput["lines"][number]> = {},
) => ({
  variantId,
  quantity,
  freeQuantity: 0,
  unitPrice: cents(unitPrice),
  isGift: false,
  lotCode: null,
  expiresOn: null,
  ...extra,
});

describe("registro de compras", () => {
  let t: TestDatabase;
  let supplierId: string;
  let banco: string;
  let vanessa: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    const { rows } = await t.client.query<{ id: string }>(
      "INSERT INTO suppliers (name) VALUES ('Andina') RETURNING id",
    );
    supplierId = rows[0]?.id ?? "";
    banco = await accountId(t.client, "Banco");
    vanessa = await partnerId(t.client, "Vanessa");
  });

  afterAll(async () => {
    await t.close();
  });

  const purchase = (
    lines: RegisterPurchaseInput["lines"],
    payments: RegisterPurchaseInput["payments"],
    shipping: Cents = cents(0),
  ): RegisterPurchaseInput => ({
    supplierId,
    purchaseDate: "2026-12-20",
    invoiceNumber: "F-120",
    shipping,
    notes: null,
    lines,
    payments,
  });

  const scalar = async (sql: string, params: unknown[]): Promise<unknown> => {
    const { rows } = await t.client.query<{ value: unknown }>(sql, params);
    return rows[0]?.value;
  };

  it("crea lotes con el costo real, entra al stock, paga desde Banco y con aporte de la socia", async () => {
    const unify = await createVariant(t.client, { salePriceBs: "300.00" });
    const gel = await createVariant(t.client, { salePriceBs: "150.00" });
    const muestra = await createVariant(t.client, { salePriceBs: "40.00" });

    // Ejemplo §4.2: 10 + 1 a 220, otras 9 unidades a 100, envío 20 → 1 Bs por unidad.
    const result = await registerPurchase(
      purchase(
        [
          line(unify, 10, 22000, { freeQuantity: 1, expiresOn: "2027-10-31", lotCode: "L1" }),
          line(gel, 9, 10000),
          line(muestra, 2, 0, { isGift: true }),
        ],
        [
          { source: "account", payerId: banco, amount: cents(250000) },
          { source: "partner", payerId: vanessa, amount: cents(62000) },
        ],
        cents(2000),
      ),
      null,
      t.db,
    );

    const detail = await getPurchase(result.id, t.db);
    expect(detail.header).toMatchObject({
      supplierName: "Andina",
      totalBs: "3120.00",
      units: 22,
      status: "registered",
      invoiceNumber: "F-120",
    });
    const costs = Object.fromEntries(detail.lots.map((lot) => [lot.variantId, lot.landedUnitCostBs]));
    expect(costs).toEqual({ [unify]: "201.00", [gel]: "101.00", [muestra]: "0.00" });
    expect(detail.payments.map((p) => [p.payerName, p.amountBs])).toEqual([
      ["Banco", "2500.00"],
      ["Vanessa", "620.00"],
    ]);

    expect(await scalar("SELECT on_hand AS value FROM v_variant_stock WHERE variant_id = $1", [unify])).toBe(11);
    expect(await scalar("SELECT on_hand AS value FROM v_variant_stock WHERE variant_id = $1", [muestra])).toBe(2);
    expect(await scalar("SELECT balance_bs AS value FROM v_account_balance WHERE account_id = $1", [banco])).toBe(
      "-2500.00",
    );
    expect(
      await scalar(
        "SELECT amount_bs AS value FROM capital_movements WHERE purchase_id = $1 AND type = 'contribution'",
        [result.id],
      ),
    ).toBe("620.00");

    // 201 + mayor(20%, 50) = 251 → 255; el precio de 300 no cambia. Gel: 101 + 50 = 151 → 155 (subió desde 150).
    expect(result.raised).toBe(1);
    expect(await scalar("SELECT sale_price_bs AS value FROM product_variants WHERE id = $1", [unify])).toBe("300.00");
    expect(await scalar("SELECT sale_price_bs AS value FROM product_variants WHERE id = $1", [gel])).toBe("155.00");
    expect(await scalar("SELECT reason AS value FROM price_changes WHERE variant_id = $1", [gel])).toBe("auto_cost");

    const list = await getPurchases(t.db);
    expect(list[0]).toMatchObject({ id: result.id, totalBs: "3120.00", units: 22 });
  });

  it("no acepta un proveedor archivado ni una variante archivada; no deja nada a medias", async () => {
    const variant = await createVariant(t.client);
    const before = await scalar("SELECT count(*)::int AS value FROM purchases", []);

    await t.client.query("UPDATE suppliers SET active = false WHERE id = $1", [supplierId]);
    await expect(
      registerPurchase(
        purchase([line(variant, 1, 1000)], [{ source: "account", payerId: banco, amount: cents(1000) }]),
        null,
        t.db,
      ),
    ).rejects.toBeInstanceOf(BusinessRuleError);
    await t.client.query("UPDATE suppliers SET active = true WHERE id = $1", [supplierId]);

    const archived = await createVariant(t.client, { productId: await createProduct(t.client, { archived: true }) });
    const error = await registerPurchase(
      purchase(
        [line(variant, 1, 1000), line(archived, 1, 1000)],
        [{ source: "partner", payerId: banco, amount: cents(2000) }],
      ),
      null,
      t.db,
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).fieldErrors).toEqual({
      "lines.1.variantId": "Ese producto ya no existe o está archivado.",
      "payments.0.payerId": "Esa cuenta o socia no existe o está inactiva.",
    });

    expect(await scalar("SELECT count(*)::int AS value FROM purchases", [])).toBe(before);
  });

  it("el formulario ofrece Caja, Banco y las socias, y las variantes que se pueden comprar", async () => {
    const options = await getPurchaseFormOptions(t.db);
    expect(options.payers.map((payer) => [payer.name, payer.source])).toEqual([
      ["Banco", "account"],
      ["Caja", "account"],
      ["Ericka", "partner"],
      ["Vanessa", "partner"],
    ]);
    expect(options.variants.length).toBeGreaterThan(0);
  });
});
