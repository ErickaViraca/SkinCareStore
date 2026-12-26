import { describe, expect, it } from "vitest";

import { supplierInputSchema } from "@/server/dto/suppliers.dto";

describe("DTO de proveedores", () => {
  it("limpia espacios y deja vacíos como null", () => {
    expect(supplierInputSchema.parse({ name: "  Distribuidora Andina ", city: " ", phone: " 70712345 " })).toEqual({
      name: "Distribuidora Andina",
      city: null,
      contactName: null,
      phone: "70712345",
      notes: null,
    });
  });

  it("pide el nombre y limita el largo", () => {
    const empty = supplierInputSchema.safeParse({ name: "  " });
    expect(empty.success).toBe(false);
    expect(empty.error?.issues[0]?.message).toBe("Escribe el nombre.");
    expect(supplierInputSchema.safeParse({ name: "x".repeat(81) }).success).toBe(false);
    expect(supplierInputSchema.safeParse({ name: "Ok", phone: "1".repeat(41) }).success).toBe(false);
  });
});
