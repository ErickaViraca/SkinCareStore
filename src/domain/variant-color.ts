/**
 * Color de una variante (docs/ESPECIFICACION.md, decisión 44). Sin valor por
 * defecto: vacío = no aplica (por ejemplo, un exfoliante). Con color, el tono
 * es obligatorio. Los textos en español están en `src/lib/variant-colors.ts`.
 */
export const VARIANT_COLORS = ["untinted", "tinted"] as const;

export type VariantColor = (typeof VARIANT_COLORS)[number];
