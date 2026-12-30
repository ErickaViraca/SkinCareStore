import "server-only";

import { type Cents } from "@/domain/money";
import { type PriceChangeReason, type StockMovementType } from "@/lib/stock-movements";

import { type StoreMarginDto } from "./settings.dto";

/** Lote de una variante, como lo muestra la ficha. */
export interface VariantLotDto {
  readonly id: string;
  readonly purchaseId: string;
  /** "AAAA-MM-DD". */
  readonly purchaseDate: string;
  /** Proveedor, o `null` en el inventario inicial. */
  readonly supplierName: string | null;
  readonly lotCode: string | null;
  readonly expiresOn: string | null;
  readonly expired: boolean;
  readonly isGift: boolean;
  readonly costCents: Cents;
  readonly received: number;
  readonly remaining: number;
}

export interface StockMovementDto {
  readonly id: string;
  readonly type: StockMovementType;
  readonly quantity: number;
  readonly reason: string | null;
  readonly purchaseId: string | null;
  readonly supplierName: string | null;
  /** Fecha y hora ISO. */
  readonly createdAt: string;
}

export interface PriceChangeDto {
  readonly id: string;
  readonly oldCents: Cents;
  readonly newCents: Cents;
  readonly reason: PriceChangeReason;
  readonly createdByName: string | null;
  readonly createdAt: string;
}

interface VariantHistoryDto {
  readonly lots: readonly VariantLotDto[];
  readonly movements: readonly StockMovementDto[];
  readonly priceChanges: readonly PriceChangeDto[];
}

/** Lotes e historial de cada variante del producto (por id de variante) y el margen de la tienda. */
export interface ProductHistoryDto {
  readonly storeMargin: StoreMarginDto;
  readonly variants: Readonly<Record<string, VariantHistoryDto>>;
}
