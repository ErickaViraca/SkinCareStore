"use client";

import CloseOutlined from "@mui/icons-material/CloseOutlined";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import { FormCard } from "@/components/ui/form-card";
import { type MutationResult, fieldError } from "@/lib/action-state";

import { type Combination, type RowValues, type VariantOptions, normalizeOptionList } from "./variant-combinations";
import { variantLabel } from "./variants-section";

/** Sugerencias: se puede escribir cualquier otro nombre (cada producto nombra sus tonos). */
const TONE_SUGGESTIONS = ["Tono claro", "Tono medio", "Tono oscuro"];
const SIZE_SUGGESTIONS = ["30 ml", "50 ml", "100 ml", "150 ml", "200 ml", "250 ml", "400 ml", "473 ml"];

const MONEY_SLOT = {
  input: { startAdornment: <InputAdornment position="start">Bs</InputAdornment> },
  htmlInput: { inputMode: "decimal" as const },
};

export interface NewVariantsState {
  readonly options: VariantOptions;
  readonly removed: ReadonlySet<string>;
  readonly rows: Readonly<Record<string, RowValues>>;
  readonly commonPrice: string;
}

interface NewVariantsCardProps {
  readonly state: NewVariantsState;
  readonly onChange: (state: NewVariantsState) => void;
  /** Combinaciones que se van a crear (sin las quitadas), en orden. */
  readonly combinations: readonly Combination[];
  readonly result: MutationResult | undefined;
}

/**
 * Variantes del producto nuevo (decisión 43): tonos y tamaños opcionales; el
 * panel arma una variante por combinación, cada una con su precio.
 */
export function NewVariantsCard({ state, onChange, combinations, result }: NewVariantsCardProps): React.JSX.Element {
  const setOptions = (options: Partial<VariantOptions>): void =>
    onChange({ ...state, options: { ...state.options, ...options } });
  const listError = fieldError(result, "variants");

  return (
    <FormCard
      title="Variantes"
      subtitle="Opcional: tonos y tamaños. Cada combinación es una variante con su precio y su stock. El stock mínimo y el margen se ajustan después en la ficha."
      error={listError}
    >
      <Stack spacing={2.5}>
        <ColorOptions options={state.options} onChange={setOptions} />
        <OptionsField
          label="Tamaños"
          helperText="Opcional. Escribe y presiona Enter, o elige uno. Ej.: 200 ml"
          suggestions={SIZE_SUGGESTIONS}
          values={state.options.sizes}
          onChange={(sizes) => setOptions({ sizes })}
        />
        <TextField
          label="Precio para todas"
          value={state.commonPrice}
          onChange={(event) => onChange({ ...state, commonPrice: event.target.value })}
          helperText="Se usa en cada variante que no tenga un precio propio. Ej.: 289,90"
          slotProps={MONEY_SLOT}
          sx={{ maxWidth: { sm: 320 } }}
        />
        <CombinationRows state={state} onChange={onChange} combinations={combinations} result={result} />
      </Stack>
    </FormCard>
  );
}

interface ColorOptionsProps {
  readonly options: VariantOptions;
  readonly onChange: (options: Partial<VariantOptions>) => void;
}

/** "Tiene color": versión sin color y/o tonos con su nombre. Sin marcar, el color no aplica. */
function ColorOptions({ options, onChange }: ColorOptionsProps): React.JSX.Element {
  return (
    <Box>
      <FormControlLabel
        control={
          <Switch checked={options.hasColor} onChange={(event) => onChange({ hasColor: event.target.checked })} />
        }
        label="Tiene color (por ejemplo, un bloqueador con o sin tinte)"
      />
      {options.hasColor && (
        <Stack spacing={1.5} sx={{ mt: 1, pl: { sm: 6 } }}>
          <FormControlLabel
            control={
              <Checkbox checked={options.untinted} onChange={(event) => onChange({ untinted: event.target.checked })} />
            }
            label="Versión sin color"
          />
          <OptionsField
            label="Tonos con color"
            helperText="Escribe el nombre como lo usa la marca y presiona Enter. Ej.: Tono medio o 02 Medium"
            suggestions={TONE_SUGGESTIONS}
            values={options.tones}
            onChange={(tones) => onChange({ tones })}
          />
        </Stack>
      )}
    </Box>
  );
}

interface OptionsFieldProps {
  readonly label: string;
  readonly helperText: string;
  readonly suggestions: readonly string[];
  readonly values: readonly string[];
  readonly onChange: (values: string[]) => void;
}

/** Lista de tonos o tamaños como etiquetas: se escribe libre o se elige una sugerencia. */
function OptionsField({ label, helperText, suggestions, values, onChange }: OptionsFieldProps): React.JSX.Element {
  return (
    <Autocomplete
      multiple
      freeSolo
      autoSelect
      options={suggestions.filter((option) => !values.includes(option))}
      value={[...values]}
      onChange={(_event, next) => onChange(normalizeOptionList(next))}
      renderInput={(params) => <TextField {...params} label={label} helperText={helperText} />}
    />
  );
}

/** Tabla de combinaciones: precio propio (opcional), código y botón para quitar la que no existe. */
function CombinationRows({ state, onChange, combinations, result }: NewVariantsCardProps): React.JSX.Element {
  const setRow = (key: string, values: Partial<RowValues>): void => {
    const current = state.rows[key] ?? { price: "", sku: "" };
    onChange({ ...state, rows: { ...state.rows, [key]: { ...current, ...values } } });
  };
  const remove = (key: string): void => onChange({ ...state, removed: new Set([...state.removed, key]) });

  if (combinations.length === 0) {
    return (
      <Typography color="error">
        {state.removed.size > 0
          ? "Quitaste todas las combinaciones: vuelve a agregarlas para guardar."
          : "Marca “Versión sin color” o agrega al menos un tono."}
        {state.removed.size > 0 && <RestoreButton onClick={() => onChange({ ...state, removed: new Set() })} />}
      </Typography>
    );
  }

  return (
    <Stack spacing={1.5}>
      <Typography variant="overline">{`Se crearán ${combinations.length} ${combinations.length === 1 ? "variante" : "variantes"}`}</Typography>
      {combinations.map((combination, index) => (
        <CombinationRow
          key={combination.key}
          combination={combination}
          values={state.rows[combination.key] ?? { price: "", sku: "" }}
          commonPrice={state.commonPrice}
          canRemove={combinations.length > 1}
          errorOf={(field) => fieldError(result, `variants.${index}.${field}`)}
          onChange={(values) => setRow(combination.key, values)}
          onRemove={() => remove(combination.key)}
        />
      ))}
      {state.removed.size > 0 && <RestoreButton onClick={() => onChange({ ...state, removed: new Set() })} />}
    </Stack>
  );
}

function RestoreButton({ onClick }: { readonly onClick: () => void }): React.JSX.Element {
  return (
    <Button color="secondary" size="small" onClick={onClick} sx={{ alignSelf: "flex-start" }}>
      Volver a agregar las combinaciones quitadas
    </Button>
  );
}

interface CombinationRowProps {
  readonly combination: Combination;
  readonly values: RowValues;
  readonly commonPrice: string;
  readonly canRemove: boolean;
  readonly errorOf: (field: string) => string | undefined;
  readonly onChange: (values: Partial<RowValues>) => void;
  readonly onRemove: () => void;
}

function CombinationRow(props: CombinationRowProps): React.JSX.Element {
  const { combination, values, errorOf } = props;
  const label = variantLabel(combination);
  // Un error de color, tono o tamaño (por ejemplo, repetida) se muestra junto al nombre.
  const comboError = errorOf("shade") ?? errorOf("color") ?? errorOf("presentation");
  const priceError = errorOf("salePrice");
  const skuError = errorOf("sku");
  return (
    <Grid container spacing={1.5} sx={{ alignItems: "center" }}>
      <Grid size={{ xs: 10, sm: 4 }}>
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          {label}
        </Typography>
        {comboError && (
          <Typography variant="body2" color="error">
            {comboError}
          </Typography>
        )}
      </Grid>
      <Grid size={{ xs: 2, sm: 1 }} sx={{ order: { sm: 4 }, textAlign: "right" }}>
        {props.canRemove && (
          <Tooltip title="Quitar esta combinación">
            <IconButton aria-label={`Quitar ${label}`} onClick={props.onRemove} size="small">
              <CloseOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Grid>
      <Grid size={{ xs: 12, sm: 3 }}>
        <TextField
          label="Precio"
          size="small"
          fullWidth
          value={values.price}
          placeholder={props.commonPrice}
          onChange={(event) => props.onChange({ price: event.target.value })}
          error={Boolean(priceError)}
          helperText={priceError}
          slotProps={{ ...MONEY_SLOT, inputLabel: { shrink: true } }}
        />
      </Grid>
      <Grid size={{ xs: 12, sm: 4 }}>
        <TextField
          label="Código (SKU)"
          size="small"
          fullWidth
          value={values.sku}
          placeholder="Automático"
          onChange={(event) => props.onChange({ sku: event.target.value })}
          error={Boolean(skuError)}
          helperText={skuError}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Grid>
    </Grid>
  );
}
