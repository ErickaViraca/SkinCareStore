import { describe, expect, it } from "vitest";

import { exampleMinimumPrice } from "@/components/settings/margin-example";

describe("exampleMinimumPrice", () => {
  it("muestra el precio mínimo de 205 y 586 Bs con el margen acordado", () => {
    expect(exampleMinimumPrice({ mode: "max", pct: "20", fixed: "50" })).toEqual([
      { cost: 20500, minimum: 25500 },
      { cost: 58600, minimum: 70500 },
    ]);
  });

  it("usa solo el dato del modo elegido", () => {
    expect(exampleMinimumPrice({ mode: "fixed", pct: "", fixed: "40" })?.[0]).toEqual({ cost: 20500, minimum: 24500 });
    expect(exampleMinimumPrice({ mode: "pct", pct: "12,5", fixed: "" })?.[0]).toEqual({ cost: 20500, minimum: 23500 });
  });

  it("sin datos válidos no muestra ejemplo", () => {
    expect(exampleMinimumPrice({ mode: "max", pct: "abc", fixed: "50" })).toBeNull();
    expect(exampleMinimumPrice({ mode: "fixed", pct: "20", fixed: "" })).toBeNull();
  });
});
