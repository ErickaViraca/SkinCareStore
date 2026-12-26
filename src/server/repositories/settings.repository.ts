import "server-only";

import { type Database } from "@/db/client";
import { settings } from "@/db/schema";

/** Acceso a la fila única de `settings` (configuración de la tienda). Patrón: **Repositorio / DAO**. */

export interface BrandingRow {
  readonly storeName: string;
  readonly logoUrl: string | null;
  readonly colorBackground: string;
  readonly colorNav: string;
  readonly colorPrimary: string;
  readonly colorSecondary: string;
  readonly colorAccent: string;
  readonly colorDanger: string;
  readonly colorText: string;
}

/** Lee el nombre, el logo y los colores de la tienda. `null` si todavía no existe la configuración. */
export async function findBranding(db: Database): Promise<BrandingRow | null> {
  const rows = await db
    .select({
      storeName: settings.storeName,
      logoUrl: settings.logoUrl,
      colorBackground: settings.colorBackground,
      colorNav: settings.colorNav,
      colorPrimary: settings.colorPrimary,
      colorSecondary: settings.colorSecondary,
      colorAccent: settings.colorAccent,
      colorDanger: settings.colorDanger,
      colorText: settings.colorText,
    })
    .from(settings)
    .limit(1);
  return rows[0] ?? null;
}

export interface StoreMarginRow {
  readonly mode: "pct" | "fixed" | "max";
  /** Porcentaje como en la base: "20.00". */
  readonly pct: string;
  /** Monto como en la base: "50.00". */
  readonly fixedBs: string;
}

const marginColumns = {
  mode: settings.defaultMarginMode,
  pct: settings.defaultMarginPct,
  fixedBs: settings.defaultMarginFixedBs,
};

/** Margen mínimo de la tienda. `null` si todavía no existe la configuración. */
export async function findStoreMargin(db: Database): Promise<StoreMarginRow | null> {
  const rows = await db.select(marginColumns).from(settings).limit(1);
  return rows[0] ?? null;
}

/** Guarda el margen mínimo de la tienda. Devuelve `null` si no existe la configuración. */
export async function updateStoreMargin(db: Database, values: StoreMarginRow): Promise<StoreMarginRow | null> {
  const rows = await db
    .update(settings)
    .set({ defaultMarginMode: values.mode, defaultMarginPct: values.pct, defaultMarginFixedBs: values.fixedBs })
    .returning(marginColumns);
  return rows[0] ?? null;
}
