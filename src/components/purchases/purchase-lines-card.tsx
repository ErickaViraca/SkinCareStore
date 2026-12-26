"use client";

import AddOutlined from "@mui/icons-material/AddOutlined";
import DeleteOutlined from "@mui/icons-material/DeleteOutlined";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

import { normalizeForSearch } from "@/components/catalog/taxonomy-filter";
import { FormCard } from "@/components/ui/form-card";
import { type Cents, formatBs } from "@/domain/money";
import { type MutationResult, fieldError } from "@/lib/action-state";

import { DraftField } from "./draft-field";
import { type LineDraft, emptyLine } from "./purchase-draft";
import { type VariantOption, variantOptionLabel } from "./purchase-options";

interface PurchaseLinesCardProps {
  readonly lines: readonly LineDraft[];
  readonly variants: readonly VariantOption[];
  /** Costo real por unidad de cada línea, si el resumen ya se puede calcular. */
  readonly landedUnitCosts: readonly Cents[] | null;
  readonly result: MutationResult | null;
  readonly onChange: (lines: LineDraft[]) => void;
}

/** Productos de la compra: cada línea es un lote (§3.3), con su costo real en vivo (§4.2). */
export function PurchaseLinesCard({
  lines,
  variants,
  landedUnitCosts,
  result,
  onChange,
}: PurchaseLinesCardProps): React.JSX.Element {
  const update = (index: number, patch: Partial<LineDraft>): void =>
    onChange(lines.map((line, at) => (at === index ? { ...line, ...patch } : line)));
  const remove = (index: number): void => onChange(lines.filter((_, at) => at !== index));

  return (
    <FormCard
      title="Productos"
      subtitle="Una línea por producto (o por lote, si vienen con distinto vencimiento). El costo real incluye el envío y los regalos."
      error={fieldError(result, "lines")}
    >
      <Stack spacing={2} useFlexGap>
        {lines.map((line, index) => (
          <LineRow
            key={line.key}
            line={line}
            index={index}
            variants={variants}
            landedUnitCost={landedUnitCosts?.[index] ?? null}
            result={result}
            canRemove={lines.length > 1}
            onChange={(patch) => update(index, patch)}
            onRemove={() => remove(index)}
          />
        ))}
        <Box>
          <Button startIcon={<AddOutlined />} color="secondary" onClick={() => onChange([...lines, emptyLine()])}>
            Agregar producto
          </Button>
        </Box>
      </Stack>
    </FormCard>
  );
}

interface LineRowProps {
  readonly line: LineDraft;
  readonly index: number;
  readonly variants: readonly VariantOption[];
  readonly landedUnitCost: Cents | null;
  readonly result: MutationResult | null;
  readonly canRemove: boolean;
  readonly onChange: (patch: Partial<LineDraft>) => void;
  readonly onRemove: () => void;
}

function LineRow({
  line,
  index,
  variants,
  landedUnitCost,
  result,
  canRemove,
  onChange,
  onRemove,
}: LineRowProps): React.JSX.Element {
  const error = (field: string): string | undefined => fieldError(result, `lines.${index}.${field}`);
  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, p: 2 }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>
          <VariantPicker line={line} variants={variants} error={error("variantId")} onChange={onChange} />
        </Grid>
        <LineAmounts line={line} error={error} onChange={onChange} />
        <LineExtras line={line} error={error} onChange={onChange} />
        <Grid
          size={{ xs: 12, md: 3 }}
          sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 1 }}
        >
          <Typography variant="body2" color="text.secondary" sx={{ textAlign: "right" }}>
            Costo real
            <Typography
              component="span"
              variant="body1"
              color="text.primary"
              sx={{ display: "block", fontWeight: 500 }}
            >
              {landedUnitCost === null ? "—" : `${formatBs(landedUnitCost)} c/u`}
            </Typography>
          </Typography>
          {canRemove && (
            <Tooltip title="Quitar">
              <IconButton aria-label={`Quitar la línea ${index + 1}`} color="error" onClick={onRemove}>
                <DeleteOutlined fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Grid>
      </Grid>
    </Box>
  );
}

interface VariantPickerProps {
  readonly line: LineDraft;
  readonly variants: readonly VariantOption[];
  readonly error: string | undefined;
  readonly onChange: (patch: Partial<LineDraft>) => void;
}

/** Buscador de producto: marca, nombre, tono o tamaño y código. */
function VariantPicker({ line, variants, error, onChange }: VariantPickerProps): React.JSX.Element {
  const selected = variants.find((variant) => variant.id === line.variantId) ?? null;
  return (
    <Autocomplete
      options={variants}
      value={selected}
      onChange={(_, variant) => onChange({ variantId: variant?.id ?? null })}
      getOptionLabel={variantOptionLabel}
      filterOptions={(options, state) => filterVariants(options, state.inputValue)}
      noOptionsText="Ningún producto coincide."
      renderInput={(params) => (
        <TextField
          {...params}
          label="Producto"
          required
          error={Boolean(error)}
          helperText={error ?? (selected ? `Código ${selected.sku}` : "Busca por marca, nombre o código.")}
        />
      )}
    />
  );
}

const NUMERIC = { htmlInput: { inputMode: "numeric" } } as const;
const DECIMAL = { htmlInput: { inputMode: "decimal" } } as const;

/** Cantidad, precio unitario y unidades de regalo del mismo producto. */
function LineAmounts({ line, error, onChange }: LineExtrasProps): React.JSX.Element {
  return (
    <>
      <Grid size={{ xs: 6, md: 2 }}>
        <DraftField
          label="Cantidad"
          required
          value={line.quantity}
          onValue={(quantity) => onChange({ quantity })}
          error={error("quantity")}
          hint={line.isGift ? "Unidades de regalo" : "Unidades pagadas"}
          slotProps={NUMERIC}
        />
      </Grid>
      <Grid size={{ xs: 6, md: 2 }}>
        <DraftField
          label="Precio unitario"
          disabled={line.isGift}
          value={line.isGift ? "" : line.unitPrice}
          onValue={(unitPrice) => onChange({ unitPrice })}
          error={error("unitPrice")}
          hint={line.isGift ? "Regalo: costo 0" : "Ej.: 220,00"}
          slotProps={DECIMAL}
        />
      </Grid>
      <Grid size={{ xs: 6, md: 2 }}>
        <DraftField
          label="Regalo (+)"
          disabled={line.isGift}
          value={line.isGift ? "" : line.freeQuantity}
          onValue={(freeQuantity) => onChange({ freeQuantity })}
          error={error("freeQuantity")}
          hint="Ej.: 1 en un 10+1"
          slotProps={NUMERIC}
        />
      </Grid>
    </>
  );
}

interface LineExtrasProps {
  readonly line: LineDraft;
  readonly error: (field: string) => string | undefined;
  readonly onChange: (patch: Partial<LineDraft>) => void;
}

/** Regalo de otro producto, vencimiento y código de lote (los dos últimos, opcionales). */
function LineExtras({ line, error, onChange }: LineExtrasProps): React.JSX.Element {
  return (
    <>
      <Grid size={{ xs: 12, md: 3 }} sx={{ display: "flex", alignItems: "center" }}>
        <FormControlLabel
          control={<Checkbox checked={line.isGift} onChange={(event) => onChange({ isGift: event.target.checked })} />}
          label="Regalo de otro producto"
        />
      </Grid>
      <Grid size={{ xs: 6, md: 3 }}>
        <DraftField
          label="Vence"
          type="date"
          value={line.expiresOn}
          onValue={(expiresOn) => onChange({ expiresOn })}
          error={error("expiresOn")}
          hint="Opcional"
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </Grid>
      <Grid size={{ xs: 6, md: 3 }}>
        <DraftField
          label="Lote"
          value={line.lotCode}
          onValue={(lotCode) => onChange({ lotCode })}
          error={error("lotCode")}
          hint="Opcional"
          slotProps={{ htmlInput: { maxLength: 40 } }}
        />
      </Grid>
    </>
  );
}

/** Busca por todas las palabras escritas en marca, nombre, tono/tamaño y código. */
function filterVariants(options: readonly VariantOption[], input: string): VariantOption[] {
  const words = normalizeForSearch(input).split(/\s+/).filter(Boolean);
  return options.filter((option) => {
    const haystack = normalizeForSearch(`${variantOptionLabel(option)} ${option.sku}`);
    return words.every((word) => haystack.includes(word));
  });
}
