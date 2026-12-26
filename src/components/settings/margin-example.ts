import { type Cents, cents, parseMoneyInput } from "@/domain/money";
import { type MarginMode, type MarginPolicy, calculateMinimumPrice, parsePercent } from "@/domain/pricing";
import { Ratio } from "@/domain/ratio";

/** Costos de ejemplo para mostrar cómo queda el precio mínimo con el margen elegido. */
const EXAMPLE_COSTS: readonly Cents[] = [cents(20500), cents(58600)];

interface MarginInputs {
  readonly mode: MarginMode;
  /** Como se escribe en el formulario: "20" o "12,5". */
  readonly pct: string;
  /** Como se escribe en el formulario: "50" o "50,00". */
  readonly fixed: string;
}

function toPolicy({ mode, pct, fixed }: MarginInputs): MarginPolicy | null {
  const percent = (() => {
    try {
      return parsePercent(pct.replace(",", "."));
    } catch {
      return null;
    }
  })();
  const amount = parseMoneyInput(fixed);
  if (mode === "pct") return percent && { mode, pct: percent };
  if (mode === "fixed") return amount === null ? null : { mode, fixed: amount };
  return percent && amount !== null ? { mode, pct: percent, fixed: amount } : null;
}

/**
 * Precio mínimo de dos costos de ejemplo (205 y 586 Bs) con el margen escrito,
 * calculado como en el resto del sistema (redondeo incluido). `null` si falta un dato.
 */
export function exampleMinimumPrice(inputs: MarginInputs): { cost: Cents; minimum: Cents }[] | null {
  const policy = toPolicy(inputs);
  if (!policy) return null;
  return EXAMPLE_COSTS.map((cost) => ({ cost, minimum: calculateMinimumPrice(Ratio.of(cost), policy) }));
}
