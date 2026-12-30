import { describe, expect, it } from "vitest";

import {
  type LotItem,
  type MovementItem,
  lotDetails,
  lotSource,
  marginText,
  movementDate,
  movementText,
  nextExpiry,
  priceChangeText,
} from "@/components/products/variant-insight-data";

const lot = (values: Partial<LotItem>): LotItem => ({
  id: "l",
  purchaseId: "p",
  purchaseDate: "2027-01-05",
  supplierName: "Andina",
  lotCode: null,
  expiresOn: null,
  expired: false,
  isGift: false,
  costCents: 21100,
  received: 6,
  remaining: 6,
  ...values,
});

const movement = (values: Partial<MovementItem>): MovementItem => ({
  id: "m",
  type: "purchase",
  quantity: 6,
  reason: null,
  purchaseId: "p",
  supplierName: "Andina",
  createdAt: "2027-01-20T15:00:00.000Z",
  ...values,
});

const STORE = { mode: "max", pct: "20.00", fixedCents: 5000 } as const;

describe("textos del panel de la variante", () => {
  it("margen: el de la tienda o el propio, en cada modo", () => {
    expect(marginText(null, STORE)).toBe("El mayor: 20% o Bs 50,00 (de la tienda)");
    expect(marginText({ mode: "pct", pct: "12.50", fixedCents: null }, STORE)).toBe("12,5% (propio)");
    expect(marginText({ mode: "fixed", pct: null, fixedCents: 3000 }, STORE)).toBe("Bs 30,00 (propio)");
    expect(marginText({ mode: "max", pct: null, fixedCents: null }, STORE)).toBe("El mayor: 0% o Bs 0,00 (propio)");
  });

  it("próximo vencimiento: entre los lotes con unidades y sin vencer", () => {
    expect(
      nextExpiry([
        lot({ expiresOn: "2027-10-31" }),
        lot({ expiresOn: "2027-04-30" }),
        lot({ expiresOn: "2027-01-31", remaining: 0 }),
        lot({ expiresOn: "2026-12-31", expired: true }),
        lot({ expiresOn: null }),
      ]),
    ).toBe("2027-04-30");
    expect(nextExpiry([lot({})])).toBeNull();
  });

  it("de dónde vino el lote y su detalle", () => {
    expect(lotSource(lot({}))).toBe("Compra Andina");
    expect(lotSource(lot({ supplierName: null }))).toBe("Inventario inicial");
    expect(lotDetails(lot({ lotCode: "L-77", expiresOn: "2027-10-31" }))).toBe(
      "Lote L-77 · vence 31/10/2027 · costo Bs 211,00",
    );
    expect(lotDetails(lot({ expiresOn: "2026-12-01", expired: true, isGift: true }))).toBe(
      "venció 01/12/2026 · regalo",
    );
    expect(lotDetails(lot({}))).toBe("sin vencimiento · costo Bs 211,00");
  });

  it("cada movimiento dice qué fue", () => {
    expect(movementText(movement({}))).toBe("Compra Andina");
    expect(movementText(movement({ type: "purchase_void", quantity: -6 }))).toBe("Compra anulada Andina");
    expect(movementText(movement({ type: "initial", supplierName: null }))).toBe("Inventario inicial");
    expect(movementText(movement({ type: "purchase_void", supplierName: null }))).toBe("Inventario inicial anulado");
    expect(
      movementText(movement({ type: "damaged", purchaseId: null, supplierName: null, reason: "envase roto" })),
    ).toBe("Dañado: envase roto");
    expect(movementText(movement({ type: "expired", purchaseId: null, supplierName: null }))).toBe("Vencido");
  });

  it("cambio de precio con quién lo hizo, y la fecha en hora de Bolivia", () => {
    const change = { id: "c", oldCents: 25000, newCents: 28000, createdAt: "2027-01-21T02:00:00.000Z" };
    expect(priceChangeText({ ...change, reason: "manual", createdByName: "Vanessa" })).toBe(
      "Bs 250,00 → Bs 280,00 · a mano, Vanessa",
    );
    expect(priceChangeText({ ...change, reason: "auto_cost", createdByName: null })).toBe(
      "Bs 250,00 → Bs 280,00 · subió solo (costo)",
    );
    expect(movementDate(change.createdAt)).toBe("20/01/2027");
  });
});
