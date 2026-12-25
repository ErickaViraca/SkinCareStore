import { type VariantColor } from "@/domain/variant-color";

/** Textos en español del color de una variante. La página pública usa los mismos. */
export const VARIANT_COLOR_LABELS: Readonly<Record<VariantColor, string>> = {
  untinted: "Sin color",
  tinted: "Con color",
};
