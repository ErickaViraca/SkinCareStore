"use client";

import TextField, { type TextFieldProps } from "@mui/material/TextField";

type DraftFieldProps = Omit<TextFieldProps, "value" | "onChange" | "error" | "helperText"> & {
  readonly value: string;
  readonly onValue: (value: string) => void;
  /** Error del servidor para este campo; si no hay, se muestra `hint`. */
  readonly error?: string;
  readonly hint?: string;
};

/** Campo controlado del formulario de compra: valor, error del servidor o ayuda debajo. */
export function DraftField({ value, onValue, error, hint = " ", ...props }: DraftFieldProps): React.JSX.Element {
  return (
    <TextField
      fullWidth
      {...props}
      value={value}
      onChange={(event) => onValue(event.target.value)}
      error={Boolean(error)}
      helperText={error ?? hint}
    />
  );
}
