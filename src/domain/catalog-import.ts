import { type Cents, parseMoneyInput } from "./money";
import { type SkinType, normalizeSkinTypes } from "./skin-types";
import { numberedSku, suggestSku } from "./sku";
import { slugify } from "./slug";
import { type VariantColor } from "./variant-color";

/**
 * Plan de la carga inicial de productos desde la hoja de revisión del Excel
 * (docs/ESPECIFICACION.md §9). Lógica pura: recibe las filas aprobadas y
 * devuelve los productos y variantes a crear, con su slug y su código (SKU)
 * calculados como en el panel, y las filas que no se pueden cargar.
 */

/** Una fila de la hoja "REVISIÓN PRODUCTOS", tal como quedó revisada. */
export interface ImportRow {
  /** Fila en el Excel original, para encontrarla. */
  readonly sheetRow: number;
  readonly brand: string;
  readonly product: string;
  /** "Sin color", "Con color" o vacío. */
  readonly color: string;
  readonly tone: string;
  readonly size: string;
  readonly category: string;
  /** Tipos de piel separados por coma: "Seca, Sensible". */
  readonly skinTypes: string;
  /** Precio de venta como en la hoja: "290" o "289,90". */
  readonly price: string;
  /** Notas de la columna "Revisar". */
  readonly review: string;
}

/** Reglas acordadas con la dueña para las dudas que quedaron en la hoja. */
export interface ImportRules {
  /** Fila con la duda "¿Tiene color?" y sin color elegido → este color. */
  readonly colorWhenAsked: VariantColor;
  /** Fila "Con color" sin nombre de tono → este tono. */
  readonly toneWhenMissing: string;
}

const AGREED_RULES: ImportRules = { colorWhenAsked: "untinted", toneWhenMissing: "Tono medio" };

interface PlannedVariant {
  readonly sheetRow: number;
  readonly sku: string;
  readonly color: VariantColor | null;
  readonly shade: string | null;
  readonly presentation: string | null;
  readonly salePriceCents: Cents;
}

interface PlannedProduct {
  readonly slug: string;
  readonly name: string;
  readonly brandSlug: string;
  readonly categorySlug: string;
  readonly skinTypes: readonly SkinType[];
  readonly variants: readonly PlannedVariant[];
}

interface SkippedRow {
  readonly sheetRow: number;
  readonly reason: string;
}

export interface ImportPlan {
  readonly products: readonly PlannedProduct[];
  readonly skipped: readonly SkippedRow[];
}

/** Textos de la hoja → códigos de tipo de piel (src/lib/skin-types.ts). */
const SKIN_TYPE_BY_LABEL: Readonly<Record<string, SkinType>> = {
  grasa: "oily",
  seca: "dry",
  mixta: "combination",
  sensible: "sensitive",
  "con acne": "acne_prone",
  "con manchas": "hyperpigmentation",
  madura: "mature",
  "todo tipo": "all",
};

const COLOR_BY_LABEL: Readonly<Record<string, VariantColor>> = { "sin color": "untinted", "con color": "tinted" };

/** Sin tildes, minúsculas y espacios simples, para comparar textos de la hoja. */
const plain = (text: string): string =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().replace(/\s+/g, " ").toLowerCase();

const clean = (text: string): string => text.trim().replace(/\s+/g, " ");

/** Error de una fila que impide cargarla. */
class RowError extends Error {}

function parseSkinTypes(text: string): SkinType[] {
  const codes = new Set<SkinType>();
  for (const part of text.split(",")) {
    if (plain(part) === "") continue;
    const code = SKIN_TYPE_BY_LABEL[plain(part)];
    if (!code) throw new RowError(`Tipo de piel desconocido: "${clean(part)}".`);
    codes.add(code);
  }
  return [...codes];
}

/** Color y tono de la fila, aplicando las reglas acordadas. */
function colorAndShade(row: ImportRow, rules: ImportRules): { color: VariantColor | null; shade: string | null } {
  let color: VariantColor | null = null;
  if (plain(row.color) !== "") {
    color = COLOR_BY_LABEL[plain(row.color)] ?? null;
    if (!color) throw new RowError(`Color desconocido: "${clean(row.color)}".`);
  } else if (plain(row.review).includes("tiene color?")) {
    color = rules.colorWhenAsked;
  }
  if (color !== "tinted") return { color, shade: null };
  return { color, shade: clean(row.tone) || rules.toneWhenMissing };
}

function parsePrice(text: string): Cents {
  if (clean(text) === "") throw new RowError("Falta el precio de venta.");
  const price = parseMoneyInput(clean(text));
  if (price === null || price < 0) throw new RowError(`Precio de venta inválido: "${clean(text)}".`);
  return price;
}

interface Draft {
  readonly key: string;
  readonly name: string;
  readonly brandName: string;
  readonly brandSlug: string;
  readonly categorySlug: string;
  readonly skinTypes: Set<SkinType>;
  readonly variants: Omit<PlannedVariant, "sku">[];
}

/** El primer valor libre: el base o, si ya se usó, numerado ("-2", "-3"…). Lo marca como usado. */
function firstFree(base: string, used: Set<string>, numbered: (base: string, attempt: number) => string): string {
  let value = base;
  let attempt = 1;
  while (used.has(value)) {
    attempt += 1;
    value = numbered(base, attempt);
  }
  used.add(value);
  return value;
}

interface ParsedRow {
  readonly key: string;
  readonly variantKey: string;
  readonly name: string;
  readonly brandName: string;
  readonly brandSlug: string;
  readonly categorySlug: string;
  readonly skinTypes: readonly SkinType[];
  readonly variant: Omit<PlannedVariant, "sku">;
}

/** Valida una fila y la deja lista para agruparla; lanza `RowError` si no se puede cargar. */
function parseRow(row: ImportRow, rules: ImportRules): ParsedRow {
  const brandSlug = slugify(row.brand);
  const name = clean(row.product);
  if (brandSlug === "" || slugify(name) === "") throw new RowError("Falta la marca o el nombre del producto.");
  const categorySlug = slugify(row.category);
  if (categorySlug === "") throw new RowError("Falta la categoría.");
  const { color, shade } = colorAndShade(row, rules);
  const presentation = clean(row.size) || null;
  const salePriceCents = parsePrice(row.price);
  const skinTypes = parseSkinTypes(row.skinTypes);
  const key = `${brandSlug}|${plain(name)}`;
  return {
    key,
    variantKey: [key, color ?? "", plain(shade ?? ""), plain(presentation ?? "")].join("|"),
    name,
    brandName: clean(row.brand),
    brandSlug,
    categorySlug,
    skinTypes,
    variant: { sheetRow: row.sheetRow, color, shade, presentation, salePriceCents },
  };
}

/** Agrega la fila a su producto (lo crea si es la primera). */
function addToDraft(drafts: Map<string, Draft>, parsed: ParsedRow): void {
  const draft = drafts.get(parsed.key) ?? {
    key: parsed.key,
    name: parsed.name,
    brandName: parsed.brandName,
    brandSlug: parsed.brandSlug,
    categorySlug: parsed.categorySlug,
    skinTypes: new Set<SkinType>(),
    variants: [],
  };
  if (draft.categorySlug !== parsed.categorySlug) {
    throw new RowError("Otra fila del mismo producto tiene otra categoría.");
  }
  for (const type of parsed.skinTypes) draft.skinTypes.add(type);
  draft.variants.push(parsed.variant);
  drafts.set(parsed.key, draft);
}

/** Producto final: slug libre "marca-producto" y un código por variante. */
function finishDraft(draft: Draft, usedSlugs: Set<string>, usedSkus: Set<string>): PlannedProduct {
  return {
    slug: firstFree(slugify(`${draft.brandName} ${draft.name}`), usedSlugs, (base, attempt) => `${base}-${attempt}`),
    name: draft.name,
    brandSlug: draft.brandSlug,
    categorySlug: draft.categorySlug,
    skinTypes: orderSkinTypes(draft.skinTypes),
    variants: draft.variants.map((variant) => ({
      ...variant,
      sku: firstFree(
        suggestSku({
          brandName: draft.brandName,
          productName: draft.name,
          // "Sin color" entra en el código, como en el panel.
          shade: variant.color === "untinted" ? "Sin color" : variant.shade,
          presentation: variant.presentation,
        }),
        usedSkus,
        numberedSku,
      ),
    })),
  };
}

/**
 * Arma el plan: agrupa las filas por marca + producto (sin importar mayúsculas
 * ni tildes), calcula el slug "marca-producto" y un código por variante. Una
 * fila con error o repetida en su producto queda en `skipped` con el motivo.
 */
export function planCatalogImport(rows: readonly ImportRow[], rules: ImportRules = AGREED_RULES): ImportPlan {
  const drafts = new Map<string, Draft>();
  const skipped: SkippedRow[] = [];
  const seenVariants = new Set<string>();

  for (const row of rows) {
    try {
      const parsed = parseRow(row, rules);
      if (seenVariants.has(parsed.variantKey)) throw new RowError("Variante repetida en el mismo producto.");
      addToDraft(drafts, parsed);
      seenVariants.add(parsed.variantKey);
    } catch (error: unknown) {
      if (!(error instanceof RowError)) throw error;
      skipped.push({ sheetRow: row.sheetRow, reason: error.message });
    }
  }

  const usedSlugs = new Set<string>();
  const usedSkus = new Set<string>();
  return { products: [...drafts.values()].map((draft) => finishDraft(draft, usedSlugs, usedSkus)), skipped };
}

/** El tipo "all" junto con otros no suma: se quedan los específicos, en el orden de la lista. */
function orderSkinTypes(types: ReadonlySet<SkinType>): SkinType[] {
  const ordered = normalizeSkinTypes([...types]);
  const specific = ordered.filter((type) => type !== "all");
  return specific.length > 0 ? specific : ordered;
}
