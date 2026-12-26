import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { registerPurchaseAction, voidPurchaseAction } from "@/server/controllers/purchases.actions";
import { requireAdminSession } from "@/server/controllers/session.controller";
import { UnauthorizedError } from "@/server/errors/app-error";
import { registerPurchase, voidPurchase } from "@/server/services/purchases.service";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/server/controllers/session.controller", () => ({ requireAdminSession: vi.fn() }));
vi.mock("@/server/services/purchases.service", () => ({ registerPurchase: vi.fn(), voidPurchase: vi.fn() }));

const ID = "6f1c1f9e-8d43-4a43-9b0e-1d2b3c4d5e6f";
const INPUT = {
  supplierId: ID,
  purchaseDate: "2026-12-20",
  lines: [{ variantId: ID, quantity: "2", unitPrice: "100" }],
  payments: [{ source: "account", payerId: ID, amount: "200" }],
};

describe("acción de registrar compra", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireAdminSession).mockResolvedValue({ id: "admin-1", email: "a@b.c", name: "Ericka" });
    vi.mocked(registerPurchase).mockResolvedValue({ id: ID, raised: 2 });
  });

  it("valida, registra con la usuaria de la sesión y refresca", async () => {
    expect(await registerPurchaseAction(INPUT)).toEqual({ ok: true, data: { id: ID, raised: 2 } });
    expect(registerPurchase).toHaveBeenCalledWith(
      expect.objectContaining({ shipping: 0, lines: [expect.objectContaining({ quantity: 2, unitPrice: 10000 })] }),
      "admin-1",
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("con datos inválidos o sin sesión no registra", async () => {
    const invalid = await registerPurchaseAction({
      ...INPUT,
      payments: [{ source: "account", payerId: ID, amount: "150" }],
    });
    expect(invalid).toMatchObject({
      ok: false,
      error: { fieldErrors: { payments: expect.stringContaining("Faltan Bs 50,00") } },
    });
    vi.mocked(requireAdminSession).mockRejectedValue(new UnauthorizedError());
    expect((await registerPurchaseAction(INPUT)).ok).toBe(false);
    expect(registerPurchase).not.toHaveBeenCalled();
  });

  it("anular valida el motivo y anula con la usuaria de la sesión", async () => {
    expect(await voidPurchaseAction({ id: ID, reason: "entry_error", refundAccountId: ID })).toEqual({
      ok: true,
      data: null,
    });
    expect(voidPurchase).toHaveBeenCalledWith(
      { id: ID, reason: "entry_error", comment: null, refundAccountId: ID },
      "admin-1",
    );
    expect(refresh).toHaveBeenCalled();
    expect((await voidPurchaseAction({ id: ID, reason: "other" })).ok).toBe(false);
    expect(voidPurchase).toHaveBeenCalledTimes(1);
  });
});
