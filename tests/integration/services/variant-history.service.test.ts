import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { toProductHistoryDto } from "@/server/mappers/variant-history.mapper";
import { getProductHistory } from "@/server/services/variant-history.service";

import { createLotWithStock, createProduct, createVariant } from "../../helpers/fixtures";
import { type TestDatabase, createTestDatabase } from "../../helpers/pglite";

describe("historial de las variantes en la ficha", () => {
  let t: TestDatabase;
  let productId: string;
  let claro: string;
  let medio: string;
  let early: string;
  let later: string;

  beforeAll(async () => {
    t = await createTestDatabase();
    productId = await createProduct(t.client);
    claro = await createVariant(t.client, { productId });
    medio = await createVariant(t.client, { productId });
    await createVariant(t.client); // de otro producto: no aparece
    later = await createLotWithStock(t.client, claro, { quantity: 6, costBs: "211.00", expiresInDays: 300 });
    early = await createLotWithStock(t.client, claro, { quantity: 5, costBs: "207.00", expiresInDays: 90 });
    await t.client.query("UPDATE stock_movements SET created_at = now() - interval '1 day' WHERE lot_id = $1", [later]);
    await t.client.query(
      // Las horas, explícitas: en la prueba todo pasa en el mismo instante.
      `INSERT INTO stock_movements (variant_id, lot_id, quantity, type, reason, created_at)
       VALUES ($1, $2, -1, 'damaged', 'envase roto', now() + interval '1 hour')`,
      [claro, early],
    );
    const { rows } = await t.client.query<{ id: string }>("SELECT id FROM admin_users LIMIT 1");
    await t.client.query(
      "INSERT INTO price_changes (variant_id, old_price_bs, new_price_bs, reason, created_by) VALUES ($1, '250.00', '280.00', 'manual', $2)",
      [claro, rows[0]?.id ?? null],
    );
  });

  afterAll(async () => {
    await t.close();
  });

  it("agrupa por variante: lotes por vencimiento, movimientos y cambios de precio", async () => {
    const history = toProductHistoryDto(await getProductHistory(productId, t.db));
    expect(Object.keys(history.variants)).toEqual([claro]);
    expect(history.variants[medio]).toBeUndefined();
    expect(history.storeMargin).toEqual({ mode: "max", pct: "20.00", fixedCents: 5000 });

    const variant = history.variants[claro];
    expect(variant?.lots.map((lot) => [lot.id, lot.costCents, lot.received, lot.remaining, lot.expired])).toEqual([
      [early, 20700, 5, 4, false],
      [later, 21100, 6, 6, false],
    ]);
    expect(variant?.lots[0]?.supplierName).toMatch(/^Proveedor/);
    expect(variant?.movements.map((movement) => [movement.type, movement.quantity, movement.reason])).toEqual([
      ["damaged", -1, "envase roto"],
      ["purchase", 5, null],
      ["purchase", 6, null],
    ]);
    expect(variant?.priceChanges).toMatchObject([{ oldCents: 25000, newCents: 28000, reason: "manual" }]);
  });

  it("marca vencido el lote cuya fecha ya llegó", async () => {
    const history = toProductHistoryDto(await getProductHistory(productId, t.db), "2099-01-01");
    expect(history.variants[claro]?.lots.every((lot) => lot.expired)).toBe(true);
  });

  it("no muestra los lotes de una compra anulada", async () => {
    await t.client.query(
      "UPDATE purchases SET status = 'voided', voided_at = now(), void_reason = 'entry_error' WHERE id = (SELECT purchase_id FROM lots WHERE id = $1)",
      [later],
    );
    const history = toProductHistoryDto(await getProductHistory(productId, t.db));
    expect(history.variants[claro]?.lots.map((lot) => lot.id)).toEqual([early]);
  });
});
