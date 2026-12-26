"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { useState, useTransition } from "react";

import { centsToInput } from "@/components/products/form-data";
import { FormCard } from "@/components/ui/form-card";
import { Toast, type ToastMessage } from "@/components/ui/toast";
import { formatBs } from "@/domain/money";
import { type MarginMode } from "@/domain/pricing";
import { type MutationResultWith, fieldError } from "@/lib/action-state";

import { exampleMinimumPrice } from "./margin-example";

interface StoreMargin {
  readonly mode: MarginMode;
  /** Como en la base: "20.00". */
  readonly pct: string;
  readonly fixedCents: number;
}

interface StoreMarginFormProps {
  readonly initial: StoreMargin;
  readonly save: (input: unknown) => Promise<MutationResultWith<{ raised: number }>>;
}

const MODES: readonly { value: MarginMode; label: string }[] = [
  { value: "max", label: "El mayor de los dos" },
  { value: "pct", label: "Porcentaje sobre el costo" },
  { value: "fixed", label: "Monto fijo sobre el costo" },
];

/** "20.00" → "20"; "12.50" → "12,5". */
const pctToInput = (pct: string): string => String(Number(pct)).replace(".", ",");

/**
 * Margen mínimo de la tienda (§4.5). Con él se calcula el precio mínimo de las
 * variantes sin margen propio; al guardar, los precios que quedan por debajo
 * suben solos al nuevo mínimo, con aviso para revisar.
 */
export function StoreMarginForm({ initial, save }: StoreMarginFormProps): React.JSX.Element {
  const [mode, setMode] = useState<MarginMode>(initial.mode);
  const [pct, setPct] = useState(pctToInput(initial.pct));
  const [fixed, setFixed] = useState(centsToInput(initial.fixedCents));
  const [result, setResult] = useState<MutationResultWith<{ raised: number }> | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (): void => {
    startTransition(async () => {
      const response = await save({ mode, pct, fixed });
      setResult(response);
      if (response.ok) setToast({ text: savedMessage(response.data.raised), severity: "success" });
    });
  };
  const generalError = result && !result.ok && !result.error.fieldErrors ? result.error.message : null;

  return (
    <FormCard
      title="Margen mínimo"
      subtitle="Con él se calcula el precio mínimo de cada variante a partir de su costo. Una variante puede tener su propio margen en su ficha."
      error={generalError}
    >
      <Grid container spacing={2}>
        <MarginFields
          values={{ mode, pct, fixed }}
          onMode={setMode}
          onPct={setPct}
          onFixed={setFixed}
          result={result}
        />
        <Grid size={12}>
          <MarginExample example={exampleMinimumPrice({ mode, pct, fixed })} />
        </Grid>
        <Grid size={12}>
          <Typography variant="body2" color="text.secondary">
            Al guardar, los precios que queden por debajo del nuevo mínimo suben solos y quedan marcados para revisar.
            Los precios nunca bajan solos.
          </Typography>
        </Grid>
        <Grid size={12}>
          <Button variant="contained" onClick={submit} disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </Grid>
      </Grid>
      <Toast message={toast} onClose={() => setToast(null)} />
    </FormCard>
  );
}

interface MarginFieldsProps {
  readonly values: { readonly mode: MarginMode; readonly pct: string; readonly fixed: string };
  readonly onMode: (mode: MarginMode) => void;
  readonly onPct: (pct: string) => void;
  readonly onFixed: (fixed: string) => void;
  readonly result: MutationResultWith<{ raised: number }> | null;
}

/** Modo y, según el modo, porcentaje y/o monto fijo. */
function MarginFields({ values, onMode, onPct, onFixed, result }: MarginFieldsProps): React.JSX.Element {
  const pctError = fieldError(result, "pct");
  const fixedError = fieldError(result, "fixed");
  return (
    <>
      <Grid size={{ xs: 12, md: 6 }}>
        <TextField
          select
          label="Cómo se calcula"
          value={values.mode}
          onChange={(event) => onMode(event.target.value as MarginMode)}
          fullWidth
        >
          {MODES.map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </TextField>
      </Grid>
      <Grid size={{ xs: 6, md: 3 }}>
        {values.mode !== "fixed" && (
          <TextField
            label="Porcentaje"
            value={values.pct}
            onChange={(event) => onPct(event.target.value)}
            error={Boolean(pctError)}
            helperText={pctError ?? "Ej.: 20"}
            fullWidth
            slotProps={{
              input: { endAdornment: <InputAdornment position="end">%</InputAdornment> },
              htmlInput: { inputMode: "decimal" },
            }}
          />
        )}
      </Grid>
      <Grid size={{ xs: 6, md: 3 }}>
        {values.mode !== "pct" && (
          <TextField
            label="Monto fijo"
            value={values.fixed}
            onChange={(event) => onFixed(event.target.value)}
            error={Boolean(fixedError)}
            helperText={fixedError ?? "Ej.: 50"}
            fullWidth
            slotProps={{
              input: { startAdornment: <InputAdornment position="start">Bs</InputAdornment> },
              htmlInput: { inputMode: "decimal" },
            }}
          />
        )}
      </Grid>
    </>
  );
}

/** Cómo queda el precio mínimo de dos costos de ejemplo con el margen escrito. */
function MarginExample({ example }: { readonly example: ReturnType<typeof exampleMinimumPrice> }): React.JSX.Element {
  return (
    <Alert severity="info" icon={false}>
      {example === null ? (
        "Escribe el porcentaje y el monto para ver un ejemplo."
      ) : (
        <>
          <Typography variant="body2" component="span" sx={{ fontWeight: 600 }}>
            Ejemplo:
          </Typography>{" "}
          {example.map((line) => `costo ${formatBs(line.cost)} → mínimo ${formatBs(line.minimum)}`).join(" · ")}
        </>
      )}
    </Alert>
  );
}

function savedMessage(raised: number): string {
  if (raised === 0) return "Margen guardado. Ningún precio quedó por debajo del mínimo.";
  return `Margen guardado. ${raised} ${raised === 1 ? "precio subió" : "precios subieron"} al nuevo mínimo.`;
}
