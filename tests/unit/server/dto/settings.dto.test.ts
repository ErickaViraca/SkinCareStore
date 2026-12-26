import { describe, expect, it } from "vitest";

import { storeMarginSchema } from "@/server/dto/settings.dto";

const errorsOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  Object.fromEntries((result.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]));

describe("DTO del margen de la tienda", () => {
  it("convierte porcentaje y monto como se escriben en Bolivia", () => {
    expect(storeMarginSchema.parse({ mode: "max", pct: "12,5", fixed: "50,00" })).toEqual({
      mode: "max",
      pct: "12.5",
      fixed: 5000,
    });
  });

  it("pide solo lo que usa cada modo", () => {
    expect(storeMarginSchema.safeParse({ mode: "pct", pct: "20" }).success).toBe(true);
    expect(storeMarginSchema.safeParse({ mode: "fixed", fixed: "50" }).success).toBe(true);
    expect(errorsOf(storeMarginSchema.safeParse({ mode: "max", pct: "", fixed: "" }))).toEqual({
      pct: "Escribe el porcentaje.",
      fixed: "Escribe el monto.",
    });
  });

  it("rechaza un modo desconocido o valores inválidos", () => {
    expect(errorsOf(storeMarginSchema.safeParse({ mode: "otro" }))).toHaveProperty("mode");
    expect(errorsOf(storeMarginSchema.safeParse({ mode: "pct", pct: "-5" }))).toHaveProperty("pct");
    expect(errorsOf(storeMarginSchema.safeParse({ mode: "fixed", fixed: "abc" }))).toHaveProperty("fixed");
  });
});
