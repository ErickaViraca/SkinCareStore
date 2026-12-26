"use client";

import AddOutlined from "@mui/icons-material/AddOutlined";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Tooltip from "@mui/material/Tooltip";

import { centsToInput } from "@/components/products/form-data";
import { FormCard } from "@/components/ui/form-card";
import { type Cents, cents, formatBs, parseMoneyInput } from "@/domain/money";
import { type MutationResult, fieldError } from "@/lib/action-state";

import { DraftField } from "./draft-field";
import { type PaymentDraft, emptyPayment } from "./purchase-draft";
import { type PayerOption, payerLabel, payerValue } from "./purchase-options";

interface PurchasePaymentsCardProps {
  readonly payments: readonly PaymentDraft[];
  readonly payers: readonly PayerOption[];
  /** Total de la compra y lo que falta pagar, si ya se pueden calcular. */
  readonly totals: { readonly total: Cents; readonly unpaid: Cents } | null;
  readonly result: MutationResult | null;
  readonly onChange: (payments: PaymentDraft[]) => void;
}

/**
 * "¿Con qué dinero se pagó?" (§4.10): Caja o Banco, o una socia con su dinero
 * (queda como aporte de capital a su nombre). Puede ser un pago mixto.
 */
export function PurchasePaymentsCard({
  payments,
  payers,
  totals,
  result,
  onChange,
}: PurchasePaymentsCardProps): React.JSX.Element {
  const update = (index: number, patch: Partial<PaymentDraft>): void =>
    onChange(payments.map((payment, at) => (at === index ? { ...payment, ...patch } : payment)));
  const fillRemaining = (index: number): void => {
    if (!totals || totals.unpaid <= 0) return;
    const typed = parseMoneyInput((payments[index]?.amount ?? "").trim()) ?? 0;
    update(index, { amount: centsToInput(cents(typed + totals.unpaid)) });
  };

  return (
    <FormCard
      title="¿Con qué dinero se pagó?"
      subtitle="Si pagó una socia con su dinero, queda como aporte de capital a su nombre."
      error={fieldError(result, "payments")}
    >
      <Stack spacing={2} useFlexGap>
        {payments.map((payment, index) => (
          <PaymentRow
            key={payment.key}
            payment={payment}
            index={index}
            payers={payers}
            result={result}
            canRemove={payments.length > 1}
            onChange={(patch) => update(index, patch)}
            onRemove={() => onChange(payments.filter((_, at) => at !== index))}
          />
        ))}
        {totals && totals.unpaid > 0 && (
          <Box>
            <Button size="small" color="secondary" onClick={() => fillRemaining(payments.length - 1)}>
              Sumar lo que falta al último pago ({formatBs(totals.unpaid)})
            </Button>
          </Box>
        )}
        <Box>
          <Button startIcon={<AddOutlined />} color="secondary" onClick={() => onChange([...payments, emptyPayment()])}>
            Agregar otro pago
          </Button>
        </Box>
        <PaymentStatus totals={totals} />
      </Stack>
    </FormCard>
  );
}

interface PaymentRowProps {
  readonly payment: PaymentDraft;
  readonly index: number;
  readonly payers: readonly PayerOption[];
  readonly result: MutationResult | null;
  readonly canRemove: boolean;
  readonly onChange: (patch: Partial<PaymentDraft>) => void;
  readonly onRemove: () => void;
}

function PaymentRow({
  payment,
  index,
  payers,
  result,
  canRemove,
  onChange,
  onRemove,
}: PaymentRowProps): React.JSX.Element {
  const payerError = fieldError(result, `payments.${index}.payerId`, `payments.${index}.source`);
  return (
    <Grid container spacing={2} sx={{ alignItems: "flex-start" }}>
      <Grid size={{ xs: 12, sm: 6 }}>
        <DraftField
          select
          label="Pagado con"
          required
          value={payment.payer}
          onValue={(payer) => onChange({ payer })}
          error={payerError}
        >
          {payers.map((payer) => (
            <MenuItem key={payerValue(payer)} value={payerValue(payer)}>
              {payerLabel(payer)}
            </MenuItem>
          ))}
        </DraftField>
      </Grid>
      <Grid size={{ xs: 9, sm: 4 }}>
        <DraftField
          label="Monto"
          required
          value={payment.amount}
          onValue={(amount) => onChange({ amount })}
          error={fieldError(result, `payments.${index}.amount`)}
          hint="Ej.: 1500 o 1500,50"
          slotProps={{ htmlInput: { inputMode: "decimal" } }}
        />
      </Grid>
      <Grid size={{ xs: 3, sm: 2 }} sx={{ pt: 1 }}>
        {canRemove && (
          <Tooltip title="Quitar">
            <IconButton aria-label={`Quitar el pago ${index + 1}`} color="error" onClick={onRemove}>
              <DeleteOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Grid>
    </Grid>
  );
}

function PaymentStatus({ totals }: { readonly totals: PurchasePaymentsCardProps["totals"] }): React.JSX.Element {
  if (!totals) return <Alert severity="info">Completa los productos para ver el total a pagar.</Alert>;
  if (totals.unpaid === 0) return <Alert severity="success">Pagos completos: {formatBs(totals.total)}.</Alert>;
  const gap = formatBs(cents(Math.abs(totals.unpaid)));
  return (
    <Alert severity="warning">
      {totals.unpaid > 0 ? `Faltan ${gap}` : `Sobran ${gap}`}: los pagos tienen que sumar {formatBs(totals.total)}.
    </Alert>
  );
}
