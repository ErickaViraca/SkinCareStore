import { type VariantColor } from "@/domain/variant-color";

/**
 * Variantes de un producto nuevo (decisión 43): una por combinación de color
 * o tono y tamaño. Todo es opcional: sin tonos ni tamaños queda una sola
 * variante básica. Los nombres de los tonos son propios de cada producto.
 */

/** Tonos y tamaños elegidos en el formulario. */
export interface VariantOptions {
  /** El producto tiene color (por ejemplo, un bloqueador con o sin tinte). */
  readonly hasColor: boolean;
  /** Incluye la versión sin color (solo si `hasColor`). */
  readonly untinted: boolean;
  /** Nombres de los tonos con color (solo si `hasColor`). */
  readonly tones: readonly string[];
  readonly sizes: readonly string[];
}

export const EMPTY_OPTIONS: VariantOptions = { hasColor: false, untinted: false, tones: [], sizes: [] };

/** Una combinación: lo que identifica a cada variante. */
export interface Combination {
  /** Identificador estable de la combinación dentro del formulario. */
  readonly key: string;
  readonly color: VariantColor | null;
  readonly shade: string | null;
  readonly presentation: string | null;
}

/** Precio y código escritos en la fila de una combinación. */
export interface RowValues {
  readonly price: string;
  readonly sku: string;
}

/** Agrega un tono o tamaño a la lista, sin espacios de más ni repetidos (sin importar mayúsculas). */
export function normalizeOptionList(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const clean = value.trim().replace(/\s+/g, " ");
    const key = clean.toLocaleLowerCase("es");
    if (clean === "" || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result;
}

const colorChoices = (options: VariantOptions): readonly { color: VariantColor | null; shade: string | null }[] => {
  if (!options.hasColor) return [{ color: null, shade: null }];
  return [
    ...(options.untinted ? [{ color: "untinted" as const, shade: null }] : []),
    ...options.tones.map((tone) => ({ color: "tinted" as const, shade: tone })),
  ];
};

/**
 * Todas las combinaciones de color/tono × tamaño, en el orden en que se eligieron.
 * Con color pero sin "sin color" ni tonos todavía, no hay combinaciones.
 */
export function buildCombinations(options: VariantOptions): Combination[] {
  const sizes: readonly (string | null)[] = options.sizes.length > 0 ? options.sizes : [null];
  return colorChoices(options).flatMap((choice) =>
    sizes.map((presentation) => ({
      key: [choice.color ?? "", choice.shade ?? "", presentation ?? ""].join("|").toLocaleLowerCase("es"),
      ...choice,
      presentation,
    })),
  );
}

/**
 * Lo que se envía al servidor: una variante por combinación que no se quitó.
 * Una fila sin precio usa el "precio para todas". El servidor vuelve a validar todo.
 */
export function variantsInput(
  combinations: readonly Combination[],
  rows: Readonly<Record<string, RowValues>>,
  commonPrice: string,
): Record<string, unknown>[] {
  return combinations.map((combination) => {
    const row = rows[combination.key];
    return {
      color: combination.color ?? "",
      shade: combination.shade ?? "",
      presentation: combination.presentation ?? "",
      salePrice: row?.price.trim() ? row.price : commonPrice,
      sku: row?.sku ?? "",
      published: true,
    };
  });
}
