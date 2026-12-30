/** Cómo se ve cada tipo de movimiento de stock en el historial de la ficha. */
export const STOCK_MOVEMENT_LABELS = {
  initial: "Inventario inicial",
  purchase: "Compra",
  purchase_void: "Compra anulada",
  sale: "Venta",
  sale_void: "Venta anulada",
  adjustment: "Ajuste",
  expired: "Vencido",
  damaged: "Dañado",
  sample: "Muestra",
  supplier_return: "Devuelto al proveedor",
  count: "Cuadre de inventario",
} as const;

export type StockMovementType = keyof typeof STOCK_MOVEMENT_LABELS;

/** Por qué cambió un precio. */
export const PRICE_CHANGE_LABELS = {
  manual: "a mano",
  auto_cost: "subió solo (costo)",
  auto_margin: "subió solo (margen)",
} as const;

export type PriceChangeReason = keyof typeof PRICE_CHANGE_LABELS;
