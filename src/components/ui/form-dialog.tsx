"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import { useEffect, useRef, useState } from "react";

import { type MutationResult } from "@/lib/action-state";

import { type FormAttempt, useFormAttempt } from "./use-form-attempt";

interface FormDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly submitLabel: string;
  /** Envía el formulario al servidor. */
  readonly onSubmit: (formData: FormData) => Promise<MutationResult>;
  readonly onSuccess: () => void;
  readonly onClose: () => void;
  /** Campos del formulario; reciben el último intento para mostrar errores y lo escrito. */
  readonly children: (attempt: FormAttempt | null) => React.ReactNode;
}

/**
 * Ventana con un formulario corto (crear o editar).
 * Usa `useActionState` (guía de frontend §4): mientras se envía, el botón se
 * deshabilita; si el servidor rechaza, muestra el mensaje y los errores por campo.
 * "Guardar" también se deshabilita mientras un campo avisa un error propio
 * (`setCustomValidity`, por ejemplo un nombre que ya existe).
 */
export function FormDialog(props: FormDialogProps): React.JSX.Element {
  const [attempt, submit, pending] = useFormAttempt(props.onSubmit, props.onSuccess);
  const result = attempt?.result;
  const formRef = useRef<HTMLFormElement>(null);
  const [blocked, setBlocked] = useState(false);
  const refreshBlocked = (): void => setBlocked(hasFieldError(formRef.current));

  // Al abrir y después de cada intento, los campos pueden traer un error propio.
  useEffect(() => {
    setBlocked(hasFieldError(formRef.current));
  }, [attempt]);

  return (
    <Dialog open={props.open} onClose={props.onClose} fullWidth maxWidth="xs">
      <form ref={formRef} action={submit} noValidate onChange={refreshBlocked}>
        <DialogTitle>{props.title}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
          {result && !result.ok && !result.error.fieldErrors && <Alert severity="error">{result.error.message}</Alert>}
          {props.children(attempt)}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button variant="outlined" color="secondary" onClick={props.onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" disabled={pending || blocked}>
            {pending ? "Guardando…" : props.submitLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/** Algún campo del formulario marcó un error propio con `setCustomValidity`. */
function hasFieldError(form: HTMLFormElement | null): boolean {
  if (!form) return false;
  return Array.from(form.elements).some(
    (element) => element instanceof HTMLInputElement && element.validity.customError,
  );
}
