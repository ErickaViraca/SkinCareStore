"use client";

import TextField from "@mui/material/TextField";
import { useLayoutEffect, useRef, useState } from "react";

import { type FormAttempt } from "@/components/ui/use-form-attempt";
import { fieldError } from "@/lib/action-state";

interface NameFieldProps {
  readonly attempt: FormAttempt | null;
  /** Nombre actual al editar. */
  readonly initial: string | undefined;
  readonly example: string;
  readonly label?: string;
  readonly maxLength?: number;
  /** Pone el cursor en el campo al abrir (en las ventanas). */
  readonly autoFocus?: boolean;
  /**
   * Revisa el nombre mientras se escribe (por ejemplo, si ya existe).
   * Devuelve el mensaje de error o `null`. Con error, el formulario no se puede guardar.
   */
  readonly validate?: (value: string) => string | null;
}

/**
 * Campo "Nombre" (marcas, categorías, productos): conserva lo escrito, avisa
 * mientras se escribe (`validate`) y muestra el error del servidor.
 */
export function NameField({
  attempt,
  initial,
  example,
  label = "Nombre",
  maxLength = 80,
  autoFocus = true,
  validate,
}: NameFieldProps): React.JSX.Element {
  const defaultValue = attempt?.values.name ?? initial ?? "";
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(() => validate?.(defaultValue) ?? null);
  const serverError = fieldError(attempt?.result, "name");
  const error = serverError ?? localError;

  // El navegador marca el campo como inválido: el formulario deshabilita "Guardar" (FormDialog).
  useLayoutEffect(() => {
    inputRef.current?.setCustomValidity(localError ?? "");
  }, [localError]);

  return (
    <TextField
      key={`name-${attempt?.count ?? 0}`}
      name="name"
      label={label}
      fullWidth
      defaultValue={defaultValue}
      required
      autoFocus={autoFocus}
      inputRef={inputRef}
      onChange={(event) => {
        const message = validate?.(event.target.value) ?? null;
        // Se aplica ya, antes de que el formulario revise su validez en el mismo evento.
        event.target.setCustomValidity(message ?? "");
        setLocalError(message);
      }}
      error={Boolean(error)}
      helperText={error ?? `Por ejemplo: ${example}`}
      slotProps={{ htmlInput: { maxLength } }}
    />
  );
}
