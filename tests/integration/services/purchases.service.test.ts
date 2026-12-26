import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { type Cents, cents } from "@/domain/money";
import { type RegisterPurchaseInput } from "@/server/dto/purchases.dto";
import { BusinessRuleError, NotFoundError, ValidationError } from "@/server/errors/app-error";
import {
  getPurchase,
  getPurchaseFormOptions,
  getPurchases,
  registerPurchase,
  voidPurchase,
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

  describe("anular", () => {
    const register = async (variantId: string, payments: RegisterPurchaseInput["payments"]): Promise<string> =>
      (await registerPurchase(purchase([line(variantId, 4, 5000)], payments), null, t.db)).id;

    it("saca las unidades, devuelve lo de la tienda a la cuenta elegida y anula el aporte de la socia", async () => {
      const variant = await createVariant(t.client, { salePriceBs: "100.00" });
      const caja = await accountId(t.client, "Caja");
      const id = await register(variant, [
        { source: "account", payerId: banco, amount: cents(15000) },
        { source: "partner", payerId: vanessa, amount: cents(5000) },
      ]);
      const cajaBefore = Number(
        await scalar("SELECT balance_bs AS value FROM v_account_balance WHERE account_id = $1", [caja]),
      );

      await voidPurchase(
        { id, reason: "not_arrived", comment: "El proveedor devolvió en efectivo", refundAccountId: caja },
        null,
        t.db,
      );

      const detail = await getPurchase(id, t.db);
      expect(detail.header).toMatchObject({
        status: "voided",
        voidReason: "not_arrived",
        voidComment: "El proveedor devolvió en efectivo",
        refundAccountName: "Caja",
      });
      expect(await scalar("SELECT on_hand AS value FROM v_variant_stock WHERE variant_id = $1", [variant])).toBe(0);
      expect(
        Number(await scalar("SELECT balance_bs AS value FROM v_account_balance WHERE account_id = $1", [caja])),
      ).toBe(cajaBefore + 150);
      expect(await scalar("SELECT status AS value FROM capital_movements WHERE purchase_id = $1", [id])).toBe("voided");
      // El precio no baja solo.
      expect(await scalar("SELECT sale_price_bs AS value FROM product_variants WHERE id = $1", [variant])).toBe(
        "100.00",
      );

      await expect(
        voidPurchase({ id, reason: "entry_error", comment: null, refundAccountId: caja }, null, t.db),
      ).rejects.toThrow("ya está anulada");
    });

    it("no se puede si alguna unidad ya salió del stock", async () => {
      const variant = await createVariant(t.client, { salePriceBs: "100.00" });
      const id = await register(variant, [{ source: "account", payerId: banco, amount: cents(20000) }]);
      const lot = await scalar("SELECT id AS value FROM lots WHERE purchase_id = $1", [id]);
      await t.client.query(
        "INSERT INTO stock_movements (variant_id, lot_id, quantity, type) VALUES ($1, $2, -1, 'damaged')",
        [variant, lot],
      );

      await expect(
        voidPurchase({ id, reason: "entry_error", comment: null, refundAccountId: banco }, null, t.db),
      ).rejects.toThrow("1 unidad ya salió del stock");
      expect((await getPurchase(id, t.db)).header.status).toBe("registered");
    });

    it("si la tienda puso dinero, pide la cuenta de devolución; si pagó solo una socia, no hace falta", async () => {
      const variant = await createVariant(t.client, { salePriceBs: "100.00" });
      const storePaid = await register(variant, [{ source: "account", payerId: banco, amount: cents(20000) }]);
      await expect(
        voidPurchase({ id: storePaid, reason: "entry_error", comment: null, refundAccountId: null }, null, t.db),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        voidPurchase({ id: storePaid, reason: "entry_error", comment: null, refundAccountId: vanessa }, null, t.db),
      ).rejects.toBeInstanceOf(ValidationError);

      const partnerOnly = await register(variant, [{ source: "partner", payerId: vanessa, amount: cents(20000) }]);
      await voidPurchase(
        { id: partnerOnly, reason: "other", comment: "Se cargó dos veces", refundAccountId: null },
        null,
        t.db,
      );
      expect((await getPurchase(partnerOnly, t.db)).header.refundAccountName).toBeNull();

      await expect(
        voidPurchase(
          { id: "00000000-0000-4000-8000-000000000000", reason: "entry_error", comment: null, refundAccountId: null },
          null,
          t.db,
        ),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it("la base exige un motivo conocido y comentario con «Otro»", async () => {
      const variant = await createVariant(t.client);
      const id = await register(variant, [{ source: "partner", payerId: vanessa, amount: cents(20000) }]);
      await expect(
        t.client.query(
          "UPDATE purchases SET status = 'voided', voided_at = now(), void_reason = 'otro' WHERE id = $1",
          [id],
        ),
      ).rejects.toThrow("purchases_void_reason_known");
      await expect(
        t.client.query(
          "UPDATE purchases SET status = 'voided', voided_at = now(), void_reason = 'other' WHERE id = $1",
          [id],
        ),
      ).rejects.toThrow("purchases_void_other_needs_comment");
    });
  });
});
