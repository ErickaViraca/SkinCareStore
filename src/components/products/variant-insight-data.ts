import { type Cents, formatBs } from "@/domain/money";
import { formatIsoDate } from "@/lib/dates";
import {
  PRICE_CHANGE_LABELS,
  type PriceChangeReason,
  STOCK_MOVEMENT_LABELS,
  type StockMovementType,
} from "@/lib/stock-movements";

/**
 * Lotes e historial de una variante, como los manda el servidor
 * (coinciden con `VariantHistoryDto`; los componentes no importan el servidor).
 */
export interface LotItem {
  readonly id: string;
  readonly purchaseId: string;
  readonly purchaseDate: string;
  readonly supplierName: string | null;
  readonly lotCode: string | null;
  readonly expiresOn: string | null;
  readonly expired: boolean;
  readonly isGift: boolean;
  readonly costCents: number;
  readonly received: number;
  readonly remaining: number;
}

export interface MovementItem {
  readonly id: string;
  readonly type: StockMovementType;
  readonly quantity: number;
  readonly reason: string | null;
  readonly purchaseId: string | null;
  readonly supplierName: string | null;
  readonly createdAt: string;
}

export interface PriceChangeItem {
  readonly id: string;
  readonly oldCents: number;
  readonly newCents: number;
  readonly reason: PriceChangeReason;
  readonly createdByName: string | null;
  readonly createdAt: string;
}

export interface HistoryItem {
  readonly lots: readonly LotItem[];
  readonly movements: readonly MovementItem[];
  readonly priceChanges: readonly PriceChangeItem[];
}

export interface MarginItem {
  readonly mode: "pct" | "fixed" | "max";
  readonly pct: string | null;
  readonly fixedCents: number | null;
}

export const EMPTY_HISTORY: HistoryItem = { lots: [], movements: [], priceChanges: [] };

const bs = (amount: number): string => formatBs(amount as Cents);

/** "20.00" → "20%"; "12.50" → "12,5%". */
function percent(pct: string | null): string {
  return `${Number(pct ?? "0").toLocaleString("es-BO", { maximumFractionDigits: 2 })}%`;
}

/** El margen con el que se calcula el precio mínimo, y de dónde sale. */
export function marginText(own: MarginItem | null, store: MarginItem): string {
  const margin = own ?? store;
  const text = {
    pct: percent(margin.pct),
    fixed: bs(margin.fixedCents ?? 0),
    max: `El mayor: ${percent(margin.pct)} o ${bs(margin.fixedCents ?? 0)}`,
  }[margin.mode];
  return `${text} (${own ? "propio" : "de la tienda"})`;
}

/** Vencimiento más próximo entre los lotes que todavía tienen unidades vendibles. */
export function nextExpiry(lots: readonly LotItem[]): string | null {
  const dates = lots
    .filter((lot) => lot.remaining > 0 && !lot.expired && lot.expiresOn)
    .map((lot) => lot.expiresOn ?? "");
  return dates.toSorted((a, b) => a.localeCompare(b))[0] ?? null;
}

/** "Compra Distribuidora Andina" o "Inventario inicial". */
export function lotSource(lot: Pick<LotItem, "supplierName">): string {
  return lot.supplierName === null ? "Inventario inicial" : `Compra ${lot.supplierName}`;
}

/** Detalle de un lote: "Lote L-77 · vence 31/10/2027 · costo Bs 211,00". */
export function lotDetails(lot: LotItem): string {
  const expiry = lot.expired ? "venció" : "vence";
  const parts = [
    lot.lotCode ? `Lote ${lot.lotCode}` : null,
    lot.expiresOn ? `${expiry} ${formatIsoDate(lot.expiresOn)}` : "sin vencimiento",
    lot.isGift ? "regalo" : `costo ${bs(lot.costCents)}`,
  ];
  return parts.filter(Boolean).join(" · ");
}

/** "Compra Distribuidora Andina", "Dañado: envase roto", "Inventario inicial". */
export function movementText(movement: MovementItem): string {
  const label = STOCK_MOVEMENT_LABELS[movement.type];
  if (movement.purchaseId !== null) {
    if (movement.supplierName !== null) return `${label} ${movement.supplierName}`;
    return movement.type === "purchase_void" ? "Inventario inicial anulado" : "Inventario inicial";
  }
  return movement.reason ? `${label}: ${movement.reason}` : label;
}

/** "Bs 250,00 → Bs 280,00 · a mano, Vanessa". */
export function priceChangeText(change: PriceChangeItem): string {
  const who = change.reason === "manual" && change.createdByName ? `, ${change.createdByName}` : "";
  return `${bs(change.oldCents)} → ${bs(change.newCents)} · ${PRICE_CHANGE_LABELS[change.reason]}${who}`;
}

/** Fecha de un movimiento en la hora de Bolivia: "22/01/2027". */
export function movementDate(iso: string): string {
  return new Intl.DateTimeFormat("es-BO", {
    timeZone: "America/La_Paz",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(iso));
}
