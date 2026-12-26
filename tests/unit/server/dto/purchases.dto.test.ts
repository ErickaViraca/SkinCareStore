import { describe, expect, it } from "vitest";

import { registerPurchaseSchema, voidPurchaseSchema } from "@/server/dto/purchases.dto";

const VARIANT = "6f1c1f9e-8d43-4a43-9b0e-1d2b3c4d5e6f";
const SUPPLIER = "7f1c1f9e-8d43-4a43-9b0e-1d2b3c4d5e6f";
const BANCO = "8f1c1f9e-8d43-4a43-9b0e-1d2b3c4d5e6f";
const VANESSA = "9f1c1f9e-8d43-4a43-9b0e-1d2b3c4d5e6f";

const valid = {
  supplierId: SUPPLIER,
  purchaseDate: "2026-12-20",
  invoiceNumber: " ",
  shipping: "20",
  lines: [
    {
      variantId: VARIANT,
      quantity: "10",
      freeQuantity: "1",
      unitPrice: "220",
      isGift: false,
      lotCode: "",
      expiresOn: "2027-10-31",
    },
    { variantId: VARIANT, quantity: "2", unitPrice: "99", isGift: true },
  ],
  payments: [
    { source: "account", payerId: BANCO, amount: "1500" },
    { source: "partner", payerId: VANESSA, amount: "720" },
  ],
};

function errors(input: unknown): Record<string, string> {
  const schema =
    typeof input === "object" && input !== null && "reason" in input ? voidPurchaseSchema : registerPurchaseSchema;
  const result = schema.safeParse(input);
  if (result.success) return {};
  return Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
}

describe("DTO para registrar una compra", () => {
  it("convierte montos y cantidades; un regalo de otro producto queda en 0", () => {
    const parsed = registerPurchaseSchema.parse(valid);
    expect(parsed.shipping).toBe(2000);
    expect(parsed.invoiceNumber).toBeNull();
    expect(parsed.lines[0]).toMatchObject({
      quantity: 10,
      freeQuantity: 1,
      unitPrice: 22000,
      lotCode: null,
      expiresOn: "2027-10-31",
    });
    expect(parsed.lines[1]).toMatchObject({ quantity: 2, freeQuantity: 0, unitPrice: 0, isGift: true });
    expect(parsed.payments[1]?.amount).toBe(72000);
  });

  it("los pagos tienen que sumar el total, envío incluido", () => {
    expect(errors({ ...valid, shipping: "30" })).toEqual({
      payments: "Faltan Bs 10,00: los pagos tienen que sumar Bs 2.230,00.",
    });
    expect(errors({ ...valid, shipping: "0" })).toEqual({
      payments: "Sobran Bs 20,00: los pagos tienen que sumar Bs 2.200,00.",
    });
  });

  it("marca el campo exacto de cada línea y pago", () => {
    const input = {
      ...valid,
      purchaseDate: "2099-01-01",
      lines: [{ variantId: VARIANT, quantity: "0", unitPrice: "", expiresOn: "2027-02-31" }],
      payments: [{ source: "account", payerId: BANCO, amount: "0" }],
    };
    expect(errors(input)).toMatchObject({
      purchaseDate: "La fecha no puede ser futura.",
      "lines.0.quantity": "Escribe cuántas unidades.",
      "lines.0.expiresOn": "Fecha inválida.",
      "payments.0.amount": "El monto debe ser mayor a 0.",
    });
    expect(errors({ ...input, lines: [{ variantId: VARIANT, quantity: "1", unitPrice: "" }] })).toMatchObject({
      "lines.0.unitPrice": "Escribe el precio, o márcalo como regalo.",
    });
  });

  it("pide al menos un producto y un pago, sin repetir quién pagó", () => {
    expect(errors({ ...valid, lines: [] })).toMatchObject({ lines: "Agrega al menos un producto." });
    expect(errors({ ...valid, payments: [] })).toMatchObject({ payments: "Indica con qué dinero se pagó." });
    const twice = [
      { source: "account", payerId: BANCO, amount: "1100" },
      { source: "account", payerId: BANCO, amount: "1120" },
    ];
    expect(errors({ ...valid, payments: twice })).toEqual({
      payments: "Cada cuenta o socia va en una sola línea de pago.",
    });
  });

  it("un regalo de otro producto no lleva regalos propios", () => {
    const lines = [{ variantId: VARIANT, quantity: "1", freeQuantity: "1", isGift: true }];
    expect(errors({ ...valid, lines })).toMatchObject({
      "lines.0.freeQuantity": "Un regalo de otro producto no lleva regalos propios.",
    });
  });
});

describe("DTO para anular una compra", () => {
  it("acepta un motivo conocido; comentario y cuenta vacíos quedan en null", () => {
    expect(voidPurchaseSchema.parse({ id: VARIANT, reason: "not_arrived", comment: " ", refundAccountId: "" })).toEqual(
      {
        id: VARIANT,
        reason: "not_arrived",
        comment: null,
        refundAccountId: null,
      },
    );
  });

  it("pide el motivo, y un comentario si es «Otro»", () => {
    expect(errors({ id: VARIANT, reason: "" })).toMatchObject({ reason: "Elige el motivo." });
    expect(errors({ id: VARIANT, reason: "other", comment: "" })).toEqual({ comment: "Cuenta qué pasó." });
    expect(errors({ id: VARIANT, reason: "other", comment: "Se cargó dos veces", refundAccountId: BANCO })).toEqual({});
  });
});
