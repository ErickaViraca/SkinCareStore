/** Motivos para anular una compra, como los ve la usuaria (decisión 49). */
export const VOID_REASON_LABELS = {
  not_arrived: "El pedido no llegó",
  entry_error: "Error al registrar",
  other: "Otro",
} as const;

export type VoidReasonCode = keyof typeof VOID_REASON_LABELS;
