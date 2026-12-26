"use client";

import BlockOutlined from "@mui/icons-material/BlockOutlined";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import MenuItem from "@mui/material/MenuItem";
import Radio from "@mui/material/Radio";
import RadioGroup from "@mui/material/RadioGroup";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState, useTransition } from "react";

import { Toast, type ToastMessage } from "@/components/ui/toast";
import { type Cents, formatBs } from "@/domain/money";
import { type MutationResult, type Mutation, fieldError } from "@/lib/action-state";
import { VOID_REASON_LABELS, type VoidReasonCode } from "@/lib/void-reasons";

import { DraftField } from "./draft-field";

interface VoidPurchaseProps {
  readonly purchaseId: string;
  readonly units: number;
  /** Lo que puso la tienda (Caja y Banco): vuelve a la cuenta que se elija. */
  readonly storePaidCents: Cents;
  readonly accounts: readonly { readonly id: string; readonly name: string }[];
  readonly voidAction: Mutation;
  readonly onVoided: () => void;
}

/** Botón "Anular compra" y su ventana: motivo, comentario y cuenta de devolución (decisión 49). */
function VoidPurchase(props: VoidPurchaseProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button color="error" variant="outlined" startIcon={<BlockOutlined />} onClick={() => setOpen(true)}>
        Anular compra
      </Button>
      {open && <VoidDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function VoidDialog({
  purchaseId,
  units,
  storePaidCents,
  accounts,
  voidAction,
  onVoided,
  onClose,
}: VoidPurchaseProps & { readonly onClose: () => void }): React.JSX.Element {
  const [reason, setReason] = useState<VoidReasonCode | "">("");
  const [comment, setComment] = useState("");
  const [refundAccountId, setRefundAccountId] = useState("");
  const [result, setResult] = useState<MutationResult | null>(null);
  const [pending, startTransition] = useTransition();
  const confirm = (): void =>
    startTransition(async () => {
      const response = await voidAction({ id: purchaseId, reason, comment, refundAccountId });
      setResult(response);
      if (response.ok) {
        onClose();
        onVoided();
      }
    });
  const generalError = result && !result.ok && !result.error.fieldErrors ? result.error.message : null;

  return (
    <Dialog open onClose={pending ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>¿Anular esta compra?</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Typography color="text.secondary">{effectsText(units, storePaidCents)}</Typography>
          {generalError && <Alert severity="error">{generalError}</Alert>}
          <ReasonPicker value={reason} onChange={setReason} error={fieldError(result, "reason")} />
          <DraftField
            label="Comentario"
            multiline
            minRows={2}
            required={reason === "other"}
            value={comment}
            onValue={setComment}
            error={fieldError(result, "comment")}
            hint={reason === "other" ? "Cuenta qué pasó." : "Opcional"}
            slotProps={{ htmlInput: { maxLength: 500 } }}
          />
          {storePaidCents > 0 && (
            <RefundAccountField
              amount={storePaidCents}
              accounts={accounts}
              value={refundAccountId}
              onChange={setRefundAccountId}
              error={fieldError(result, "refundAccountId")}
            />
          )}
        </Stack>
      </DialogContent>
      <VoidDialogActions pending={pending} onCancel={onClose} onConfirm={confirm} />
    </Dialog>
  );
}

function ReasonPicker({
  value,
  onChange,
  error,
}: {
  readonly value: VoidReasonCode | "";
  readonly onChange: (reason: VoidReasonCode) => void;
  readonly error: string | undefined;
}): React.JSX.Element {
  return (
    <div>
      <Typography variant="body2" color={error ? "error" : "text.secondary"}>
        Motivo *
      </Typography>
      <RadioGroup value={value} onChange={(event) => onChange(event.target.value as VoidReasonCode)}>
        {(Object.keys(VOID_REASON_LABELS) as VoidReasonCode[]).map((code) => (
          <FormControlLabel key={code} value={code} control={<Radio />} label={VOID_REASON_LABELS[code]} />
        ))}
      </RadioGroup>
      {error && (
        <Typography variant="caption" color="error">
          {error}
        </Typography>
      )}
    </div>
  );
}

function effectsText(units: number, storePaidCents: Cents): string {
  const stock =
    units === 1 ? "Sale del stock la unidad que entró." : `Salen del stock las ${units} unidades que entraron.`;
  const money =
    storePaidCents > 0 ? ` Los ${formatBs(storePaidCents)} que puso la tienda vuelven a la cuenta que elijas.` : "";
  return `${stock}${money} Si pagó una socia, su aporte se anula. Los precios no bajan solos.`;
}

interface PurchaseActionsProps extends Omit<VoidPurchaseProps, "onVoided"> {
  /** Por qué no se puede anular, o `null` si se puede. */
  readonly blockedReason: string | null;
}

/** Acciones de la ficha de una compra registrada: anular, o el motivo por el que ya no se puede. */
export function PurchaseActions({ blockedReason, ...props }: PurchaseActionsProps): React.JSX.Element {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  if (blockedReason) return <Alert severity="info">{blockedReason}</Alert>;
  return (
    <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
      <VoidPurchase {...props} onVoided={() => setToast({ text: "Compra anulada.", severity: "success" })} />
      <Toast message={toast} onClose={() => setToast(null)} />
    </Stack>
  );
}

function VoidDialogActions({
  pending,
  onCancel,
  onConfirm,
}: {
  readonly pending: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}): React.JSX.Element {
  return (
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button color="secondary" variant="outlined" onClick={onCancel} disabled={pending}>
        Cancelar
      </Button>
      <Button color="error" variant="contained" onClick={onConfirm} disabled={pending}>
        {pending ? "Anulando…" : "Anular compra"}
      </Button>
    </DialogActions>
  );
}

interface RefundAccountFieldProps {
  readonly amount: Cents;
  readonly accounts: VoidPurchaseProps["accounts"];
  readonly value: string;
  readonly onChange: (accountId: string) => void;
  readonly error: string | undefined;
}

/** Caja o Banco: a dónde vuelve lo que puso la tienda. */
function RefundAccountField({ amount, accounts, value, onChange, error }: RefundAccountFieldProps): React.JSX.Element {
  return (
    <DraftField
      select
      required
      label={`¿A qué cuenta vuelve el dinero (${formatBs(amount)})?`}
      value={value}
      onValue={onChange}
      error={error}
    >
      {accounts.map((account) => (
        <MenuItem key={account.id} value={account.id}>
          {account.name}
        </MenuItem>
      ))}
    </DraftField>
  );
}
