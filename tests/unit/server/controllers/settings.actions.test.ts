import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireAdminSession } from "@/server/controllers/session.controller";
import { updateStoreMarginAction } from "@/server/controllers/settings.actions";
import { UnauthorizedError } from "@/server/errors/app-error";
import { changeStoreMargin } from "@/server/services/pricing.service";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/server/controllers/session.controller", () => ({ requireAdminSession: vi.fn() }));
vi.mock("@/server/services/pricing.service", () => ({ changeStoreMargin: vi.fn(async () => ({ raised: 3 })) }));

describe("acción del margen de la tienda", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAdminSession).mockResolvedValue({ id: "admin-1", email: "a@b.c", name: "Ericka" });
  });

  it("guarda con la usuaria que cambió el margen, refresca y devuelve cuántos precios subieron", async () => {
    expect(await updateStoreMarginAction({ mode: "max", pct: "20", fixed: "50" })).toEqual({
      ok: true,
      data: { raised: 3 },
    });
    expect(changeStoreMargin).toHaveBeenCalledWith({ mode: "max", pct: "20", fixed: 5000 }, "admin-1");
    expect(refresh).toHaveBeenCalled();
  });

  it("sin sesión no guarda nada", async () => {
    vi.mocked(requireAdminSession).mockRejectedValue(new UnauthorizedError());
    const result = await updateStoreMarginAction({ mode: "pct", pct: "20" });
    expect(result.ok).toBe(false);
    expect(changeStoreMargin).not.toHaveBeenCalled();
  });

  it("con datos inválidos devuelve el error del campo", async () => {
    const result = await updateStoreMarginAction({ mode: "pct", pct: "" });
    expect(result.ok ? null : result.error.fieldErrors).toEqual({ pct: "Escribe el porcentaje." });
    expect(changeStoreMargin).not.toHaveBeenCalled();
  });
});
