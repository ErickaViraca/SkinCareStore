import { type Cents, parseMoneyInput } from "./money";

/**
 * Plan del inventario inicial desde la hoja de conteo "INVENTARIO INICIAL"
 * (decisión 50). Lógica pura: recibe las filas contadas y devuelve los lotes a
 * cargar y los errores a corregir en la hoja antes de generar la migración.
 */

/** Una fila de la hoja de conteo, con los textos tal como están en la hoja. */
export interface CountRow {
  /** Fila en la hoja, para encontrarla. */
  readonly sheetRow: number;
  readonly sku: string;
  /** Costo por unidad: "215" o "189,50". Si la hoja trae un rango, se usa el mayor. */
  readonly cost: string;
  readonly quantity: string;
  /** Vencimiento opcional: "31/10/2027". */
  readonly expiresOn: string;
  readonly lotCode: string;
}

interface InitialLot {
  readonly sheetRow: number;
  readonly sku: string;
  readonly quantity: number;
  readonly costCents: Cents;
  /** Fecha ISO "2027-10-31" o `null`. */
  readonly expiresOn: string | null;
  readonly lotCode: string | null;
}

interface CountError {
  readonly sheetRow: number;
  readonly message: string;
}

export interface InitialInventoryPlan {
  readonly lots: readonly InitialLot[];
  /** Filas sin unidades: no se cargan (la variante queda con stock 0). */
  readonly empty: number;
  readonly errors: readonly CountError[];
}

const MAX_UNITS = 10_000;

/** Cantidad contada: vacío o 0 → 0; un entero positivo; si no, `null`. */
function parseQuantity(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= MAX_UNITS ? value : null;
}

/** Costo: el mayor de los números que tenga ("280-275" → 280), o `null`. */
function parseCost(text: string): Cents | null {
  const numbers = text.match(/\d+(?:[.,]\d{1,2})?/g) ?? [];
  const values = numbers.map((number) => parseMoneyInput(number));
  if (values.length === 0 || values.some((value) => value === null)) return null;
  return values.reduce<Cents>((max, value) => (value !== null && value > max ? value : max), values[0] as Cents);
}

/** "31/10/2027" → "2027-10-31"; vacío → `null`; una fecha que no existe → `undefined`. */
function parseExpiry(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
  if (!match) return undefined;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return date.toISOString().slice(0, 10);
}

type RowResult = { readonly lot: InitialLot } | { readonly error: string };

function planRow(row: CountRow, quantity: number): RowResult {
  const cost = parseCost(row.cost);
  if (row.cost.trim() === "") return { error: "Falta el costo por unidad." };
  if (cost === null) return { error: `El costo "${row.cost.trim()}" no es un monto.` };
  if (cost === 0) return { error: "El costo no puede ser 0." };
  const expiresOn = parseExpiry(row.expiresOn);
  if (expiresOn === undefined)
    return { error: `El vencimiento "${row.expiresOn.trim()}" no es una fecha (dd/mm/aaaa).` };
  const lotCode = row.lotCode.trim();
  return {
    lot: {
      sheetRow: row.sheetRow,
      sku: row.sku.trim(),
      quantity,
      costCents: cost,
      expiresOn,
      lotCode: lotCode === "" ? null : lotCode,
    },
  };
}

export function planInitialInventory(rows: readonly CountRow[]): InitialInventoryPlan {
  const lots: InitialLot[] = [];
  const errors: CountError[] = [];
  const seen = new Set<string>();
  let empty = 0;
  for (const row of rows) {
    const sku = row.sku.trim();
    if (sku === "") continue;
    if (seen.has(sku)) {
      errors.push({ sheetRow: row.sheetRow, message: `El código ${sku} está repetido.` });
      continue;
    }
    seen.add(sku);
    const quantity = parseQuantity(row.quantity);
    if (quantity === null) {
      errors.push({
        sheetRow: row.sheetRow,
        message: `La cantidad "${row.quantity.trim()}" no es un número entero de unidades.`,
      });
      continue;
    }
    if (quantity === 0) {
      empty += 1;
      continue;
    }
    const planned = planRow(row, quantity);
    if ("error" in planned) errors.push({ sheetRow: row.sheetRow, message: planned.error });
    else lots.push(planned.lot);
  }
  return { lots, empty, errors };
}
