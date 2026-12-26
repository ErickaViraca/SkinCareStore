"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition } from "react";

import { FormActions } from "@/components/ui/form-actions";
import { FormCard } from "@/components/ui/form-card";
import { type MutationResultWith, fieldError } from "@/lib/action-state";

import { type PurchaseDraft, emptyDraft, liveSummary, purchaseInput } from "./purchase-draft";
import { DraftField } from "./draft-field";
import { PurchaseLinesCard } from "./purchase-lines-card";
import { type PurchaseFormOptions } from "./purchase-options";
import { PurchasePaymentsCard } from "./purchase-payments-card";
import { PurchaseSummaryCard } from "./purchase-summary-card";

type Registered = MutationResultWith<{ readonly id: string; readonly raised: number }>;

interface PurchaseFormProps {
  readonly options: PurchaseFormOptions;
  /** Hoy en Bolivia ("AAAA-MM-DD"): fecha inicial de la compra. */
  readonly today: string;
  readonly register: (input: unknown) => Promise<Registered>;
}

/**
 * Registro de una compra (§3.3, §4.2, §4.10): proveedor y factura, productos
 * con su costo real en vivo, y con qué dinero se pagó.
 */
export function PurchaseForm(props: PurchaseFormProps): React.JSX.Element {
  const [formKey, setFormKey] = useState(0);
  const registered = useRef(false);
  // Next.js conserva oculta esta página al navegar: después de registrar, se vacía al ocultarse.
  useLayoutEffect(
    () => () => {
      if (registered.current) {
        registered.current = false;
        setFormKey((key) => key + 1);
      }
    },
    [],
  );
  return <PurchaseFormBody key={formKey} {...props} onRegistered={() => (registered.current = true)} />;
}

function PurchaseFormBody({
  options,
  today,
  register,
  onRegistered,
}: PurchaseFormProps & { readonly onRegistered: () => void }): React.JSX.Element {
  const router = useRouter();
  const [draft, setDraft] = useState<PurchaseDraft>(() => emptyDraft(today));
  const [result, setResult] = useState<Registered | null>(null);
  const [pending, startTransition] = useTransition();
  const summary = liveSummary(draft);
  const change = (patch: Partial<PurchaseDraft>): void => setDraft((current) => ({ ...current, ...patch }));

  const submit = (): void => {
    startTransition(async () => {
      const response = await register(purchaseInput(draft));
      setResult(response);
      if (response.ok) {
        onRegistered();
        router.push(`/compras/${response.data.id}?precios=${response.data.raised}`);
      }
    });
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Stack spacing={2.5} sx={{ pb: { xs: 10, md: 0 } }}>
        <FailureAlert result={result} />
        <HeaderCard draft={draft} suppliers={options.suppliers} result={result} onChange={change} />
        <PurchaseLinesCard
          lines={draft.lines}
          variants={options.variants}
          landedUnitCosts={summary?.landedUnitCosts ?? null}
          result={result}
          onChange={(lines) => change({ lines })}
        />
        <PurchaseSummaryCard summary={summary} />
        <PurchasePaymentsCard
          payments={draft.payments}
          payers={options.payers}
          totals={summary}
          result={result}
          onChange={(payments) => change({ payments })}
        />
        <FormActions>
          <Button variant="outlined" color="secondary" component={Link} href="/compras" disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={pending}>
            {pending ? "Registrando…" : "Registrar compra"}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}

interface HeaderCardProps {
  readonly draft: PurchaseDraft;
  readonly suppliers: PurchaseFormOptions["suppliers"];
  readonly result: Registered | null;
  readonly onChange: (patch: Partial<PurchaseDraft>) => void;
}

/** Proveedor, fecha, factura, envío y notas. */
function HeaderCard({ draft, suppliers, result, onChange }: HeaderCardProps): React.JSX.Element {
  const error = (field: string): string | undefined => fieldError(result, field);
  const date = { inputLabel: { shrink: true } };
  return (
    <FormCard title="Compra">
      {suppliers.length === 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Todavía no hay proveedores activos. <Link href="/proveedores">Crea uno en Proveedores</Link>.
        </Alert>
      )}
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <DraftField
            select
            label="Proveedor"
            required
            value={draft.supplierId}
            onValue={(supplierId) => onChange({ supplierId })}
            error={error("supplierId")}
          >
            {suppliers.map((supplier) => (
              <MenuItem key={supplier.id} value={supplier.id}>
                {supplier.name}
              </MenuItem>
            ))}
          </DraftField>
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DraftField
            label="Fecha"
            type="date"
            required
            value={draft.purchaseDate}
            onValue={(purchaseDate) => onChange({ purchaseDate })}
            error={error("purchaseDate")}
            slotProps={date}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <DraftField
            label="N.º de factura o nota"
            value={draft.invoiceNumber}
            onValue={(invoiceNumber) => onChange({ invoiceNumber })}
            error={error("invoiceNumber")}
            hint="Opcional"
            slotProps={{ htmlInput: { maxLength: 40 } }}
          />
        </Grid>
        <CostAndNotes draft={draft} error={error} onChange={onChange} />
      </Grid>
    </FormCard>
  );
}

interface CostAndNotesProps {
  readonly draft: PurchaseDraft;
  readonly error: (field: string) => string | undefined;
  readonly onChange: (patch: Partial<PurchaseDraft>) => void;
}

function CostAndNotes({ draft, error, onChange }: CostAndNotesProps): React.JSX.Element {
  return (
    <>
      <Grid size={{ xs: 12, sm: 6, md: 3 }}>
        <DraftField
          label="Envío"
          value={draft.shipping}
          onValue={(shipping) => onChange({ shipping })}
          error={error("shipping")}
          hint="Se reparte por igual entre las unidades"
          slotProps={{ htmlInput: { inputMode: "decimal" } }}
        />
      </Grid>
      <Grid size={{ xs: 12, md: 9 }}>
        <DraftField
          label="Notas"
          value={draft.notes}
          onValue={(notes) => onChange({ notes })}
          error={error("notes")}
          hint="Opcional"
          slotProps={{ htmlInput: { maxLength: 1000 } }}
        />
      </Grid>
    </>
  );
}

function FailureAlert({ result }: { readonly result: Registered | null }): React.JSX.Element | null {
  if (!result || result.ok) return null;
  return (
    <Alert severity="error">{result.error.fieldErrors ? "Revisa los datos marcados." : result.error.message}</Alert>
  );
}
