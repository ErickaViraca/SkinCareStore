import { describe, expect, it } from "vitest";

import {
  emptyDraft,
  emptyLine,
  emptyPayment,
  liveSummary,
  parseLine,
  parseShipping,
  purchaseInput,
} from "@/components/purchases/purchase-draft";

const line = (overrides: Partial<ReturnType<typeof emptyLine>>) => ({ ...emptyLine(), variantId: "v1", ...overrides });

describe("borrador de compra", () => {
  it("empieza con una línea y un pago vacíos, con la fecha de hoy", () => {
    const draft = emptyDraft("2026-12-26");
    expect(draft.purchaseDate).toBe("2026-12-26");
    expect(draft.lines).toHaveLength(1);
    expect(draft.payments).toHaveLength(1);
    expect(draft.lines[0]?.key).not.toBe(draft.payments[0]?.key);
  });

  it("lee una línea completa; incompleta o mal escrita da null", () => {
    expect(parseLine(line({ quantity: "10", freeQuantity: "1", unitPrice: "220,50" }))).toEqual({
      quantity: 10,
      freeQuantity: 1,
      unitPrice: 22050,
      isGift: false,
    });
    expect(parseLine(line({ quantity: "2", unitPrice: "999", freeQuantity: "3", isGift: true }))).toEqual({
      quantity: 2,
      freeQuantity: 0,
      unitPrice: 0,
      isGift: true,
    });
    expect(parseLine(line({ quantity: "", unitPrice: "10" }))).toBeNull();
    expect(parseLine(line({ quantity: "0", unitPrice: "10" }))).toBeNull();
    expect(parseLine(line({ quantity: "1,5", unitPrice: "10" }))).toBeNull();
    expect(parseLine(line({ quantity: "1", unitPrice: "0" }))).toBeNull();
    expect(parseLine(line({ quantity: "1", unitPrice: "10", freeQuantity: "x" }))).toBeNull();
  });

  it("el envío vacío es 0", () => {
    expect(parseShipping(" ")).toBe(0);
    expect(parseShipping("20")).toBe(2000);
    expect(parseShipping("veinte")).toBeNull();
  });

  it("resumen en vivo: costo real, total y cuánto falta pagar", () => {
    const draft = {
      ...emptyDraft("2026-12-26"),
      shipping: "20",
      lines: [line({ quantity: "10", freeQuantity: "1", unitPrice: "220" }), line({ quantity: "9", unitPrice: "100" })],
      payments: [emptyPayment("account:b", "2000"), emptyPayment("partner:v", "")],
    };
    expect(liveSummary(draft)).toEqual({ landedUnitCosts: [20100, 10100], units: 20, total: 312000, unpaid: 112000 });
    expect(liveSummary({ ...draft, shipping: "x" })).toBeNull();
    expect(liveSummary({ ...draft, lines: [line({ quantity: "" })] })).toBeNull();
    expect(liveSummary({ ...draft, lines: [] })).toBeNull();
  });

  it("arma lo que se envía al servidor", () => {
    const draft = {
      ...emptyDraft("2026-12-26"),
      supplierId: "s1",
      lines: [
        line({ quantity: "2", unitPrice: "5", isGift: true, freeQuantity: "1" }),
        { ...emptyLine(), quantity: "1" },
      ],
      payments: [emptyPayment("partner:v1", "10"), emptyPayment()],
    };
    expect(purchaseInput(draft)).toMatchObject({
      supplierId: "s1",
      purchaseDate: "2026-12-26",
      lines: [
        { variantId: "v1", quantity: "2", freeQuantity: "0", unitPrice: "0", isGift: true },
        { variantId: "", quantity: "1" },
      ],
      payments: [
        { source: "partner", payerId: "v1", amount: "10" },
        { source: "", payerId: "", amount: "" },
      ],
    });
  });
});
