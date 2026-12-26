import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ConflictError, NotFoundError } from "@/server/errors/app-error";
import {
  archiveSupplier,
  createSupplier,
  editSupplier,
  listSuppliers,
  restoreSupplier,
} from "@/server/services/suppliers.service";

import { type TestDatabase, createTestDatabase } from "../../helpers/pglite";

const MISSING_ID = "00000000-0000-4000-8000-000000000000";
const empty = { city: null, contactName: null, phone: null, notes: null };

describe("servicio de proveedores", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase();
  });

  afterAll(async () => {
    await t.close();
  });

  it("crea, edita y lista por nombre, con sus compras registradas", async () => {
    const andina = await createSupplier({ ...empty, name: "Distribuidora Andina", city: "La Paz" }, t.db);
    await createSupplier({ ...empty, name: "Belleza Sur" }, t.db);
    await editSupplier(andina.id, { ...empty, name: "Distribuidora Andina", phone: "70712345" }, t.db);
    await t.client.query("INSERT INTO purchases (supplier_id, purchase_date) VALUES ($1, CURRENT_DATE)", [andina.id]);
    await t.client.query(
      "INSERT INTO purchases (supplier_id, purchase_date, status, voided_at, void_reason) VALUES ($1, CURRENT_DATE, 'voided', now(), 'entry_error')",
      [andina.id],
    );

    const rows = await listSuppliers(t.db);
    expect(rows.map((row) => [row.name, row.city, row.phone, row.purchaseCount])).toEqual([
      ["Belleza Sur", null, null, 0],
      ["Distribuidora Andina", null, "70712345", 1],
    ]);
  });

  it("no repite el nombre aunque cambien las mayúsculas o los espacios", async () => {
    await createSupplier({ ...empty, name: "Dermo Import" }, t.db);
    await expect(createSupplier({ ...empty, name: "  dermo import " }, t.db)).rejects.toBeInstanceOf(ConflictError);
  });

  it("archiva y reactiva sin borrar", async () => {
    const supplier = await createSupplier({ ...empty, name: "Temporal" }, t.db);
    expect((await archiveSupplier(supplier.id, t.db)).active).toBe(false);
    expect((await restoreSupplier(supplier.id, t.db)).active).toBe(true);
  });

  it("un proveedor inexistente da NotFoundError", async () => {
    await expect(editSupplier(MISSING_ID, { ...empty, name: "X" }, t.db)).rejects.toBeInstanceOf(NotFoundError);
    await expect(archiveSupplier(MISSING_ID, t.db)).rejects.toBeInstanceOf(NotFoundError);
    await expect(restoreSupplier(MISSING_ID, t.db)).rejects.toBeInstanceOf(NotFoundError);
  });
});
