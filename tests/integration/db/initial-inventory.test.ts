import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { initialInventorySql } from "@/db/initial-inventory-sql";
import { type CountRow, planInitialInventory } from "@/domain/initial-inventory";
import { toPurchaseDetailDto, toPurchaseListItemDto } from "@/server/mappers/purchases.mapper";
import { getPurchase, getPurchases } from "@/server/services/purchases.service";

import { type TestDatabase, createTestDatabase } from "../../helpers/pglite";

const row = (
  sheetRow: number,
  sku: string,
  counted: { cost: string; quantity: string } & Partial<CountRow>,
): CountRow => ({
  sheetRow,
  sku,
  expiresOn: "",
  lotCode: "",
  ...counted,
});

// Variantes reales de los productos iniciales (migración 0013).
const OIL_CONTROL = "EUC-OIL-CONTROL-BLOQUEAD-SINCOLOR"; // precio 280
const AGUA_TERMAL = "AVE-AGUA-TERMAL-150ML";

const plan = planInitialInventory([
  row(2, OIL_CONTROL, { cost: "400", quantity: "6", expiresOn: "31/10/2027", lotCode: "L-77" }),
  row(3, AGUA_TERMAL, { cost: "138", quantity: "4" }),
  row(4, "CER-CREMA-HIDRATAN", { cost: "246", quantity: "" }),
]);
const sql = initialInventorySql(plan, "2027-01-05", "hoja de prueba");

async function apply(t: TestDatabase): Promise<void> {
  for (const statement of sql.split("--> statement-breakpoint")) await t.client.exec(statement);
}

describe("inventario inicial (decisión 50)", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase({ keepCatalogSeed: true });
    await apply(t);
  });

  afterAll(async () => {
    await t.close();
  });

  it("crea una compra sin proveedor ni pago, con un lote por variante contada y su stock", async () => {
    const { rows } = await t.client.query(`
      SELECT p.kind, p.supplier_id, p.purchase_date::text AS date, v.sku, l.quantity, l.unit_price_bs AS price,
        l.landed_unit_cost_bs AS cost, l.expires_on::text AS expires, l.lot_code, s.type, s.quantity AS moved,
        (SELECT count(*)::int FROM purchase_payments pp WHERE pp.purchase_id = p.id) AS payments
      FROM purchases p
      JOIN lots l ON l.purchase_id = p.id
      JOIN product_variants v ON v.id = l.variant_id
      JOIN stock_movements s ON s.lot_id = l.id
      ORDER BY v.sku
    `);
    const base = { kind: "initial", supplier_id: null, date: "2027-01-05", type: "initial", payments: 0 };
    expect(rows).toEqual([
      {
        ...base,
        sku: AGUA_TERMAL,
        quantity: 4,
        price: "138.00",
        cost: "138.00",
        expires: null,
        lot_code: null,
        moved: 4,
      },
      {
        ...base,
        sku: OIL_CONTROL,
        quantity: 6,
        price: "400.00",
        cost: "400.00",
        expires: "2027-10-31",
        lot_code: "L-77",
        moved: 6,
      },
    ]);
  });

  it("sube al mínimo los precios que quedaron por debajo y lo anota en el historial", async () => {
    const { rows } = await t.client.query<{
      price: string;
      minimum: string;
      raised: boolean;
      reason: string;
      old: string;
    }>(`
      SELECT v.sale_price_bs AS price, vp.minimum_price_bs AS minimum, v.price_auto_raised_at IS NOT NULL AS raised,
        pc.reason, pc.old_price_bs AS old
      FROM product_variants v
      JOIN v_variant_pricing vp ON vp.variant_id = v.id
      JOIN price_changes pc ON pc.variant_id = v.id
      WHERE v.sku = '${OIL_CONTROL}'
    `);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ raised: true, reason: "auto_cost", old: "280.00" });
    expect(rows[0]?.price).toBe(rows[0]?.minimum);
    const { rows: changes } = await t.client.query<{ n: number }>("SELECT count(*)::int AS n FROM price_changes");
    expect(changes[0]?.n).toBe(1);
  });

  it("aplicarla otra vez no agrega nada", async () => {
    await apply(t);
    const { rows } = await t.client.query<{ purchases: number; lots: number; moves: number }>(`
      SELECT (SELECT count(*)::int FROM purchases) AS purchases, (SELECT count(*)::int FROM lots) AS lots,
        (SELECT count(*)::int FROM stock_movements) AS moves
    `);
    expect(rows[0]).toEqual({ purchases: 1, lots: 2, moves: 2 });
  });

  it("en Compras se ve como «Inventario inicial», sin pagos", async () => {
    const [row] = await getPurchases(t.db);
    const listed = row && toPurchaseListItemDto(row);
    expect(listed).toMatchObject({ supplierName: "Inventario inicial", units: 10, voided: false });
    const detail = toPurchaseDetailDto(await getPurchase(listed?.id ?? "", t.db));
    expect(detail).toMatchObject({ supplierName: "Inventario inicial", payments: [], storePaidCents: 0 });
  });

  it("la base exige proveedor en una compra normal, ninguno en el inicial, y un solo inicial vigente", async () => {
    await expect(t.client.query("INSERT INTO purchases (purchase_date) VALUES (CURRENT_DATE)")).rejects.toThrow(
      /purchases_supplier_matches_kind/,
    );
    const { rows } = await t.client.query<{ id: string }>(
      "INSERT INTO suppliers (name) VALUES ('Andina') RETURNING id",
    );
    await expect(
      t.client.query("INSERT INTO purchases (kind, supplier_id, purchase_date) VALUES ('initial', $1, CURRENT_DATE)", [
        rows[0]?.id,
      ]),
    ).rejects.toThrow(/purchases_supplier_matches_kind/);
    await expect(
      t.client.query("INSERT INTO purchases (kind, purchase_date) VALUES ('initial', CURRENT_DATE)"),
    ).rejects.toThrow(/purchases_one_initial/);
  });

  it("no genera una migración sin unidades", () => {
    expect(() =>
      initialInventorySql(
        planInitialInventory([row(2, AGUA_TERMAL, { cost: "138", quantity: "0" })]),
        "2027-01-05",
        "x",
      ),
    ).toThrow(RangeError);
  });
});
