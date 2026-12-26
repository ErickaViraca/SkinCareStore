import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAdminSession } from "@/server/controllers/session.controller";
import {
  archiveSupplierAction,
  createSupplierAction,
  restoreSupplierAction,
  updateSupplierAction,
} from "@/server/controllers/suppliers.actions";
import { UnauthorizedError } from "@/server/errors/app-error";
import * as service from "@/server/services/suppliers.service";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/server/controllers/session.controller", () => ({ requireAdminSession: vi.fn() }));
vi.mock("@/server/services/suppliers.service", () => ({
  createSupplier: vi.fn(),
  editSupplier: vi.fn(),
  archiveSupplier: vi.fn(),
  restoreSupplier: vi.fn(),
}));

const ID = "6f1c1f9e-8d43-4a43-9b0e-1d2b3c4d5e6f";
const INPUT = { name: "Distribuidora Andina", city: "La Paz" };

describe("acciones de proveedores", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAdminSession).mockResolvedValue({ id: "a", email: "a@b.c", name: "Ericka" });
  });

  it.each([
    ["crear", () => createSupplierAction(INPUT), () => service.createSupplier],
    ["editar", () => updateSupplierAction({ ...INPUT, id: ID }), () => service.editSupplier],
    ["archivar", () => archiveSupplierAction(ID), () => service.archiveSupplier],
    ["reactivar", () => restoreSupplierAction(ID), () => service.restoreSupplier],
  ])("%s llama al servicio y refresca la pantalla", async (_name, run, serviceFn) => {
    expect(await run()).toEqual({ ok: true, data: null });
    expect(serviceFn()).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it("editar pasa el id aparte de los datos", async () => {
    await updateSupplierAction({ ...INPUT, id: ID });
    expect(service.editSupplier).toHaveBeenCalledWith(ID, {
      name: "Distribuidora Andina",
      city: "La Paz",
      contactName: null,
      phone: null,
      notes: null,
    });
  });

  it("sin sesión o con datos inválidos no llama al servicio", async () => {
    expect((await createSupplierAction({ name: "" })).ok).toBe(false);
    vi.mocked(requireAdminSession).mockRejectedValue(new UnauthorizedError());
    expect((await archiveSupplierAction(ID)).ok).toBe(false);
    expect(service.createSupplier).not.toHaveBeenCalled();
    expect(service.archiveSupplier).not.toHaveBeenCalled();
  });
});
