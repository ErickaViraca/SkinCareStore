import { describe, expect, it } from "vitest";

import { type ImportRow, planCatalogImport } from "@/domain/catalog-import";

let sheetRow = 1;
const row = (overrides: Partial<ImportRow> = {}): ImportRow => ({
  sheetRow: ++sheetRow,
  brand: "Eucerin",
  product: "Oil Control bloqueador",
  color: "",
  tone: "",
  size: "",
  category: "Protector facial",
  skinTypes: "",
  price: "280",
  review: "",
  ...overrides,
});

describe("planCatalogImport", () => {
  it("agrupa las filas del mismo producto en variantes, con slug y códigos como en el panel", () => {
    const plan = planCatalogImport([
      row({ color: "Sin color", skinTypes: "Grasa, Con acné" }),
      row({ color: "Con color", tone: "Tono claro" }),
      row({ product: "oil control BLOQUEADOR", color: "Con color", tone: "Tono medio", price: "289,90" }),
    ]);

    expect(plan.skipped).toEqual([]);
    expect(plan.products).toHaveLength(1);
    const [product] = plan.products;
    expect(product).toMatchObject({
      slug: "eucerin-oil-control-bloqueador",
      name: "Oil Control bloqueador",
      brandSlug: "eucerin",
      categorySlug: "protector-facial",
      skinTypes: ["oily", "acne_prone"],
    });
    expect(product?.variants.map((v) => [v.color, v.shade, v.sku, v.salePriceCents])).toEqual([
      ["untinted", null, "EUC-OIL-CONTROL-BLOQUEAD-SINCOLOR", 28000],
      ["tinted", "Tono claro", "EUC-OIL-CONTROL-BLOQUEAD-TONOCLARO", 28000],
      ["tinted", "Tono medio", "EUC-OIL-CONTROL-BLOQUEAD-TONOMEDIO", 28990],
    ]);
  });

  it("aplica las reglas acordadas: “¿Tiene color?” → sin color; con color sin tono → “Tono medio”", () => {
    const plan = planCatalogImport([
      row({ product: "Urban", review: "¿Tiene color?" }),
      row({ product: "Anthelios", color: "Con color" }),
      row({ product: "Gel limpiador" }),
    ]);
    expect(plan.products.map((p) => [p.name, p.variants[0]?.color, p.variants[0]?.shade])).toEqual([
      ["Urban", "untinted", null],
      ["Anthelios", "tinted", "Tono medio"],
      ["Gel limpiador", null, null],
    ]);
  });

  it("no carga filas sin precio, repetidas o con datos desconocidos, y dice por qué", () => {
    const plan = planCatalogImport([
      row({ sheetRow: 85, price: "" }),
      row({ sheetRow: 86, size: "200 ml" }),
      row({ sheetRow: 87, size: "200 ML" }),
      row({ sheetRow: 88, product: "Otro", skinTypes: "Rarísima" }),
      row({ sheetRow: 89, product: "Otro más", color: "Tal vez" }),
      row({ sheetRow: 90, product: "Precio raro", price: "doscientos" }),
    ]);
    expect(plan.skipped).toEqual([
      { sheetRow: 85, reason: "Falta el precio de venta." },
      { sheetRow: 87, reason: "Variante repetida en el mismo producto." },
      { sheetRow: 88, reason: 'Tipo de piel desconocido: "Rarísima".' },
      { sheetRow: 89, reason: 'Color desconocido: "Tal vez".' },
      { sheetRow: 90, reason: 'Precio de venta inválido: "doscientos".' },
    ]);
    expect(plan.products.map((p) => p.variants.length)).toEqual([1]);
  });

  it("“Todo tipo” junto con tipos específicos deja solo los específicos", () => {
    const plan = planCatalogImport([row({ skinTypes: "Todo tipo" }), row({ size: "50 ml", skinTypes: "Seca" })]);
    expect(plan.products[0]?.skinTypes).toEqual(["dry"]);
    expect(planCatalogImport([row({ skinTypes: "Todo tipo" })]).products[0]?.skinTypes).toEqual(["all"]);
  });

  it("numera los códigos y slugs repetidos entre productos distintos", () => {
    const plan = planCatalogImport([
      row({ product: "Gel de limpieza azul" }),
      row({ product: "Gel de limpieza azul ", size: "Grande" }),
      row({ product: "Gel de limpieza azúl" }),
    ]);
    expect(plan.products).toHaveLength(1);
    expect(plan.skipped).toEqual([{ sheetRow: expect.any(Number), reason: "Variante repetida en el mismo producto." }]);
    expect(plan.products[0]?.variants.map((v) => v.sku)).toEqual(["EUC-GEL-DE-LIMPIEZA", "EUC-GEL-DE-LIMPIEZA-GRANDE"]);
  });

  it("no carga filas sin marca, nombre o categoría, ni de un producto con dos categorías", () => {
    const plan = planCatalogImport([
      row({ sheetRow: 101, brand: " " }),
      row({ sheetRow: 102, product: "" }),
      row({ sheetRow: 103, category: "" }),
      row({ sheetRow: 104 }),
      row({ sheetRow: 105, size: "50 ml", category: "Sérums" }),
    ]);
    expect(plan.skipped).toEqual([
      { sheetRow: 101, reason: "Falta la marca o el nombre del producto." },
      { sheetRow: 102, reason: "Falta la marca o el nombre del producto." },
      { sheetRow: 103, reason: "Falta la categoría." },
      { sheetRow: 105, reason: "Otra fila del mismo producto tiene otra categoría." },
    ]);
    expect(plan.products.map((p) => p.variants.length)).toEqual([1]);
  });

  it("acepta reglas propias para las dudas de color", () => {
    const plan = planCatalogImport([row({ review: "¿Tiene color?" }), row({ product: "Otro", color: "con color" })], {
      colorWhenAsked: "tinted",
      toneWhenMissing: "Natural",
    });
    expect(plan.products.map((p) => [p.variants[0]?.color, p.variants[0]?.shade])).toEqual([
      ["tinted", "Natural"],
      ["tinted", "Natural"],
    ]);
  });

  it("dos productos distintos con el mismo slug quedan numerados", () => {
    const plan = planCatalogImport([row({ product: "Gel-limpieza" }), row({ product: "Gel limpieza" })]);
    expect(plan.products.map((p) => p.slug)).toEqual(["eucerin-gel-limpieza", "eucerin-gel-limpieza-2"]);
  });
});
