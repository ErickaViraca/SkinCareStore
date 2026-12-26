import { describe, expect, it } from "vitest";

import { cents } from "@/domain/money";
import { lineSubtotal, storePaidAmount, summarizePurchase, unpaidAmount, voidBlockReason } from "@/domain/purchase";

const line = (quantity: number, unitPrice: number, freeQuantity = 0, isGift = false) => ({
  quantity,
  freeQuantity,
  unitPrice: cents(unitPrice),
  isGift,
});

describe("compra: totales y pago", () => {
  it("el subtotal de una línea es cantidad pagada × precio; un regalo cuesta 0", () => {
    expect(lineSubtotal(line(10, 22000, 1))).toBe(220000);
    expect(lineSubtotal(line(2, 0, 0, true))).toBe(0);
  });

  it("ejemplo de la especificación: 10 + 1 de regalo a 220, otras 9 unidades y envío 20 Bs", () => {
    const summary = summarizePurchase(cents(2000), [line(10, 22000, 1), line(9, 10000)]);
    expect(summary.landedUnitCosts).toEqual([20100, 10100]);
    expect(summary.units).toBe(20);
    expect(summary.total).toBe(220000 + 90000 + 2000);
  });

  it("los regalos de otro producto entran al stock, pero no suman al total", () => {
    const summary = summarizePurchase(cents(0), [line(1, 5000), line(3, 0, 0, true)]);
    expect(summary).toEqual({ landedUnitCosts: [5000, 0], units: 4, total: 5000 });
  });

  it("lo que falta pagar: 0 si cuadra, positivo si falta, negativo si sobra", () => {
    const total = cents(200000);
    expect(unpaidAmount(total, [{ amount: cents(150000) }, { amount: cents(50000) }])).toBe(0);
    expect(unpaidAmount(total, [{ amount: cents(150000) }])).toBe(50000);
    expect(unpaidAmount(total, [{ amount: cents(250000) }])).toBe(-50000);
    expect(unpaidAmount(total, [])).toBe(200000);
  });
});

describe("anular una compra", () => {
  it("se puede si todas las unidades siguen en el stock", () => {
    expect(
      voidBlockReason([
        { received: 11, remaining: 11 },
        { received: 2, remaining: 2 },
      ]),
    ).toBeNull();
    expect(voidBlockReason([])).toBeNull();
  });

  it("no se puede si alguna unidad ya salió, y dice cuántas", () => {
    expect(voidBlockReason([{ received: 11, remaining: 10 }])).toBe(
      "No se puede anular: 1 unidad ya salió del stock (venta u otro movimiento). Anula primero esos movimientos.",
    );
    expect(
      voidBlockReason([
        { received: 11, remaining: 9 },
        { received: 3, remaining: 2 },
      ]),
    ).toContain("3 unidades ya salieron");
  });

  it("lo que puso la tienda es la suma de los pagos desde Caja o Banco", () => {
    const payments = [
      { source: "account" as const, amount: cents(150000) },
      { source: "partner" as const, amount: cents(50000) },
      { source: "account" as const, amount: cents(1000) },
    ];
    expect(storePaidAmount(payments)).toBe(151000);
    expect(storePaidAmount([])).toBe(0);
  });
});
