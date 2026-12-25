import { describe, expect, it } from "vitest";

import {
  EMPTY_OPTIONS,
  buildCombinations,
  normalizeOptionList,
  variantsInput,
} from "@/components/products/variant-combinations";

const shape = (options: Parameters<typeof buildCombinations>[0]) =>
  buildCombinations(options).map(({ color, shade, presentation }) => [color, shade, presentation]);

describe("buildCombinations", () => {
  it("sin tonos ni tamaños queda una sola variante básica (el color no aplica)", () => {
    expect(shape(EMPTY_OPTIONS)).toEqual([[null, null, null]]);
  });

  it("solo tamaños: una variante por tamaño, sin color", () => {
    expect(shape({ ...EMPTY_OPTIONS, sizes: ["200 ml", "400 ml"] })).toEqual([
      [null, null, "200 ml"],
      [null, null, "400 ml"],
    ]);
  });

  it("con color: sin color y cada tono, por cada tamaño", () => {
    expect(shape({ hasColor: true, untinted: true, tones: ["Tono claro", "Tono medio"], sizes: ["50 ml"] })).toEqual([
      ["untinted", null, "50 ml"],
      ["tinted", "Tono claro", "50 ml"],
      ["tinted", "Tono medio", "50 ml"],
    ]);
  });

  it("con color pero sin elegir nada todavía no hay combinaciones", () => {
    expect(shape({ ...EMPTY_OPTIONS, hasColor: true })).toEqual([]);
  });

  it("los tonos de antes no cuentan si se apaga “tiene color”", () => {
    expect(shape({ hasColor: false, untinted: true, tones: ["Tono medio"], sizes: [] })).toEqual([[null, null, null]]);
  });
});

describe("normalizeOptionList", () => {
  it("quita espacios de más y repetidos sin importar mayúsculas", () => {
    expect(normalizeOptionList([" Tono  medio ", "tono medio", "", "02 Medium"])).toEqual(["Tono medio", "02 Medium"]);
  });
});

describe("variantsInput", () => {
  it("usa el precio de la fila o, si está vacío, el precio para todas", () => {
    const combinations = buildCombinations({ hasColor: true, untinted: true, tones: ["Tono medio"], sizes: [] });
    const [untinted, medium] = combinations;
    if (!untinted || !medium) throw new Error("faltan combinaciones");
    const input = variantsInput(combinations, { [medium.key]: { price: "300", sku: "EUC-OC-TM" } }, "280");
    expect(input).toEqual([
      { color: "untinted", shade: "", presentation: "", salePrice: "280", sku: "", published: true },
      { color: "tinted", shade: "Tono medio", presentation: "", salePrice: "300", sku: "EUC-OC-TM", published: true },
    ]);
  });
});
