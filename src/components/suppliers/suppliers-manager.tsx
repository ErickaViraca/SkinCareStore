"use client";

import Grid from "@mui/material/Grid";
import TextField from "@mui/material/TextField";

import { duplicateNameMessage } from "@/components/catalog/duplicate-name";
import { NameField } from "@/components/catalog/name-field";
import { TaxonomyList, type TaxonomyListLabels } from "@/components/catalog/taxonomy-list";
import { useTaxonomyManager } from "@/components/catalog/use-taxonomy-manager";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormDialog } from "@/components/ui/form-dialog";
import { Toast } from "@/components/ui/toast";
import { type FormAttempt, initialValue } from "@/components/ui/use-form-attempt";
import { type Mutation, fieldError } from "@/lib/action-state";

/** Lo que la pantalla muestra de cada proveedor (coincide con el DTO del servidor). */
interface SupplierItem {
  readonly id: string;
  readonly name: string;
  readonly city: string | null;
  readonly contactName: string | null;
  readonly phone: string | null;
  readonly notes: string | null;
  readonly archived: boolean;
  readonly purchaseCount: number;
}

interface SupplierActions {
  readonly create: Mutation;
  readonly update: Mutation;
  readonly archive: Mutation;
  readonly restore: Mutation;
}

const LABELS: TaxonomyListLabels = {
  noun: "proveedor",
  gender: "m",
  createLabel: "Nuevo proveedor",
  searchPlaceholder: "Buscar proveedor",
  emptyTitle: "Todavía no hay proveedores",
  emptyDescription: "Crea el primero con el botón “Nuevo proveedor”.",
  detailHeader: "Ciudad y contacto",
  count: { header: "Compras", one: "compra", many: "compras" },
};

interface SuppliersManagerProps {
  readonly suppliers: readonly SupplierItem[];
  readonly actions: SupplierActions;
}

/** "Cochabamba · Ana Pérez · 70712345" (lo que haya). */
const detailOf = (supplier: SupplierItem): string | null =>
  [supplier.city, supplier.contactName, supplier.phone].filter(Boolean).join(" · ") || null;

/** Pantalla "Proveedores": lista, crear, editar, archivar y reactivar (§3.3). */
export function SuppliersManager({ suppliers, actions }: SuppliersManagerProps): React.JSX.Element {
  const manager = useTaxonomyManager(actions.restore, "Proveedor reactivado.");
  const editing = suppliers.find((supplier) => supplier.id === manager.editingId);
  const archiving = suppliers.find((supplier) => supplier.id === manager.archiveTargetId);
  const rows = suppliers.map((supplier) => ({
    id: supplier.id,
    name: supplier.name,
    detail: detailOf(supplier),
    indent: false,
    productCount: supplier.purchaseCount,
    archived: supplier.archived,
  }));

  return (
    <>
      <TaxonomyList rows={rows} labels={LABELS} actions={manager.listActions} />

      {manager.editor && (
        <FormDialog
          open
          title={editing ? "Editar proveedor" : "Nuevo proveedor"}
          submitLabel="Guardar"
          onSubmit={(formData) => {
            const input = supplierInputFromForm(formData);
            return editing ? actions.update({ id: editing.id, ...input }) : actions.create(input);
          }}
          onSuccess={() => {
            manager.closeEditor();
            manager.notify("Proveedor guardado.");
          }}
          onClose={manager.closeEditor}
        >
          {(attempt) => <SupplierFields attempt={attempt} suppliers={suppliers} editing={editing} />}
        </FormDialog>
      )}

      {archiving && (
        <ConfirmDialog
          open
          title={`¿Archivar ${archiving.name}?`}
          message="Dejará de ofrecerse al registrar compras. Sus compras se conservan. Puedes reactivarlo cuando quieras."
          confirmLabel="Archivar"
          onConfirm={() => actions.archive(archiving.id)}
          onSuccess={() => {
            manager.closeArchive();
            manager.notify("Proveedor archivado.");
          }}
          onClose={manager.closeArchive}
        />
      )}

      <Toast message={manager.toast} onClose={manager.closeToast} />
    </>
  );
}

const OPTIONAL_FIELDS = [
  { name: "city", label: "Ciudad", example: "Ej.: La Paz", maxLength: 60, size: 6 },
  { name: "contactName", label: "Persona de contacto", example: "Opcional", maxLength: 80, size: 6 },
  { name: "phone", label: "Teléfono o WhatsApp", example: "Ej.: 70712345", maxLength: 40, size: 6 },
] as const;

function supplierInputFromForm(formData: FormData): Record<string, unknown> {
  const text = (name: string): string => {
    const value = formData.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    name: text("name"),
    city: text("city"),
    contactName: text("contactName"),
    phone: text("phone"),
    notes: text("notes"),
  };
}

interface SupplierFieldsProps {
  readonly attempt: FormAttempt | null;
  readonly suppliers: readonly SupplierItem[];
  readonly editing: SupplierItem | undefined;
}

/** Campos de la ventana: nombre (avisa si ya existe), ciudad, contacto, teléfono y notas. */
function SupplierFields({ attempt, suppliers, editing }: SupplierFieldsProps): React.JSX.Element {
  const items = suppliers.map((supplier) => ({ id: supplier.id, name: supplier.name, archived: supplier.archived }));
  return (
    <>
      <NameField
        attempt={attempt}
        initial={editing?.name}
        example="Distribuidora Andina"
        validate={(name) => duplicateNameMessage({ word: "proveedor", gender: "m" }, name, items, editing?.id)}
      />
      <Grid container spacing={2}>
        {OPTIONAL_FIELDS.map((field) => (
          <Grid key={field.name} size={{ xs: 12, sm: field.size }}>
            <TextField
              key={`${field.name}-${attempt?.count ?? 0}`}
              name={field.name}
              label={field.label}
              fullWidth
              defaultValue={initialValue(attempt, field.name, editing?.[field.name])}
              error={Boolean(fieldError(attempt?.result, field.name))}
              helperText={fieldError(attempt?.result, field.name) ?? field.example}
              slotProps={{ htmlInput: { maxLength: field.maxLength } }}
            />
          </Grid>
        ))}
      </Grid>
      <TextField
        key={`notes-${attempt?.count ?? 0}`}
        name="notes"
        label="Notas"
        fullWidth
        multiline
        minRows={2}
        defaultValue={initialValue(attempt, "notes", editing?.notes)}
        error={Boolean(fieldError(attempt?.result, "notes"))}
        helperText={fieldError(attempt?.result, "notes") ?? "Ej.: entrega los martes; pide pago adelantado."}
        slotProps={{ htmlInput: { maxLength: 1000 } }}
      />
    </>
  );
}
