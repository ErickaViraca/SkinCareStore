import { describe, expect, it } from "vitest";

import { type CountRow, planInitialInventory } from "@/domain/initial-inventory";

let next = 2;
const row = (values: Partial<CountRow>): CountRow => ({
  sheetRow: next++,
  sku: "ISD-RETINAL",
  cost: "586",
  quantity: "3",
  expiresOn: "",
  lotCode: "",
  ...values,
});

const errorsOf = (rows: CountRow[]): string[] => planInitialInventory(rows).errors.map((error) => error.message);

describe("plan del inventario inicial", () => {
  it("arma un lote por fila contada con costo en centavos, vencimiento ISO y lote", () => {
    const plan = planInitialInventory([
      row({
        sheetRow: 2,
        sku: " ISD-RETINAL ",
        cost: "189,50",
        quantity: " 3 ",
        expiresOn: "5/1/2028",
        lotCode: " L-1 ",
      }),
      row({ sheetRow: 3, sku: "UMB-KIDS", cost: "250", quantity: "1" }),
    ]);
    expect(plan).toEqual({
      lots: [
        { sheetRow: 2, sku: "ISD-RETINAL", quantity: 3, costCents: 18950, expiresOn: "2028-01-05", lotCode: "L-1" },
        { sheetRow: 3, sku: "UMB-KIDS", quantity: 1, costCents: 25000, expiresOn: null, lotCode: null },
      ],
      empty: 0,
      errors: [],
    });
  });

  it("con un rango de costo usa el mayor", () => {
    expect(planInitialInventory([row({ cost: "275-280" })]).lots[0]?.costCents).toBe(28000);
  });

  it("las filas sin unidades no se cargan, aunque no tengan costo; las sin código se ignoran", () => {
    const plan = planInitialInventory([
      row({ sku: "A", quantity: "", cost: "" }),
      row({ sku: "B", quantity: "0" }),
      row({ sku: " " }),
    ]);
    expect(plan).toEqual({ lots: [], empty: 2, errors: [] });
  });

  it("explica cada fila que hay que corregir", () => {
    expect(
      errorsOf([
        row({ sku: "A", quantity: "2,5" }),
        row({ sku: "B", quantity: "-1" }),
        row({ sku: "C", quantity: "10001" }),
        row({ sku: "D", cost: "" }),
        row({ sku: "E", cost: "consultar" }),
        row({ sku: "F", cost: "0" }),
        row({ sku: "G", expiresOn: "31/02/2027" }),
        row({ sku: "H", expiresOn: "2027-10-31" }),
        row({ sku: "H" }),
      ]),
    ).toEqual([
      'La cantidad "2,5" no es un número entero de unidades.',
      'La cantidad "-1" no es un número entero de unidades.',
      'La cantidad "10001" no es un número entero de unidades.',
      "Falta el costo por unidad.",
      'El costo "consultar" no es un monto.',
      "El costo no puede ser 0.",
      'El vencimiento "31/02/2027" no es una fecha (dd/mm/aaaa).',
      'El vencimiento "2027-10-31" no es una fecha (dd/mm/aaaa).',
      "El código H está repetido.",
    ]);
  });
});
