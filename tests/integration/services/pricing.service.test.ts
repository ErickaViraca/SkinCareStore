import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { cents } from "@/domain/money";
import { changeStoreMargin, getStoreMargin, raisePricesBelowMinimum } from "@/server/services/pricing.service";

import { createLotWithStock, createVariant } from "../../helpers/fixtures";
import { type TestDatabase, createTestDatabase } from "../../helpers/pglite";

describe("margen de la tienda y subida automática de precios", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase();
  });

  afterAll(async () => {
    await t.close();
  });

  const priceOf = async (variantId: string): Promise<{ price: string; raised: boolean }> => {
    const { rows } = await t.client.query<{ price: string; raised: boolean }>(
      "SELECT sale_price_bs AS price, price_auto_raised_at IS NOT NULL AS raised FROM product_variants WHERE id = $1",
      [variantId],
    );
    const row = rows[0];
    if (!row) throw new Error("sin variante");
    return row;
  };

  it("empieza con el margen acordado: el mayor entre 20% y 50 Bs", async () => {
    expect(await getStoreMargin(t.db)).toEqual({ mode: "max", pct: "20.00", fixedCents: 5000 });
  });

  it("sube al mínimo los precios que quedan por debajo, con aviso e historial; los demás no cambian", async () => {
    const low = await createVariant(t.client, { salePriceBs: "240.00" });
    await createLotWithStock(t.client, low, { costBs: "205.00" });
    const ok = await createVariant(t.client, { salePriceBs: "400.00" });
    await createLotWithStock(t.client, ok, { costBs: "205.00" });

    const raised = await raisePricesBelowMinimum("auto_cost", null, t.db);

    expect(raised).toBe(1);
    expect(await priceOf(low)).toEqual({ price: "255.00", raised: true });
    expect(await priceOf(ok)).toEqual({ price: "400.00", raised: false });
    const { rows } = await t.client.query(
      "SELECT old_price_bs, new_price_bs, reason FROM price_changes WHERE variant_id = $1",
      [low],
    );
    expect(rows).toEqual([{ old_price_bs: "240.00", new_price_bs: "255.00", reason: "auto_cost" }]);
  });

  it("al subir el margen, sube los precios afectados y lo anota como cambio de margen", async () => {
    const variant = await createVariant(t.client, { salePriceBs: "260.00" });
    await createLotWithStock(t.client, variant, { costBs: "200.00" });

    const result = await changeStoreMargin({ mode: "pct", pct: "40", fixed: null }, null, t.db);

    expect(result.raised).toBeGreaterThanOrEqual(1);
    expect((await priceOf(variant)).price).toBe("280.00");
    expect(await getStoreMargin(t.db)).toEqual({ mode: "pct", pct: "40.00", fixedCents: 5000 });
    const { rows } = await t.client.query("SELECT reason FROM price_changes WHERE variant_id = $1", [variant]);
    expect(rows).toEqual([{ reason: "auto_margin" }]);
  });

  it("al bajar el margen, ningún precio baja solo", async () => {
    const variant = await createVariant(t.client, { salePriceBs: "500.00" });
    await createLotWithStock(t.client, variant, { costBs: "200.00" });

    expect(await changeStoreMargin({ mode: "fixed", pct: null, fixed: cents(1000) }, null, t.db)).toEqual({
      raised: 0,
    });
    expect((await priceOf(variant)).price).toBe("500.00");
  });

  it("si un precio no se puede subir, no guarda el margen", async () => {
    const before = await getStoreMargin(t.db);
    const variant = await createVariant(t.client, { salePriceBs: "100.00" });
    await createLotWithStock(t.client, variant, { costBs: "200.00" });
    await t.client.query("UPDATE product_variants SET margin_mode = 'fixed', margin_fixed_bs = 0 WHERE id = $1", [
      variant,
    ]);
    await t.client.exec(
      "ALTER TABLE product_variants ADD CONSTRAINT test_bloquea_precios CHECK (sale_price_bs < 150) NOT VALID",
    );

    await expect(changeStoreMargin({ mode: "pct", pct: "0", fixed: null }, null, t.db)).rejects.toBeInstanceOf(Error);
    expect(await getStoreMargin(t.db)).toEqual(before);
    await t.client.exec("ALTER TABLE product_variants DROP CONSTRAINT test_bloquea_precios");
  });
});
