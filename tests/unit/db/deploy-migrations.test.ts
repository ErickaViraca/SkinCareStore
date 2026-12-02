import { describe, expect, it } from "vitest";

import { decideDeployMigration } from "@/db/deploy-migrations";

const URL = "postgres://dueño@base/soleil";

describe("decideDeployMigration", () => {
  it("producción migra siempre", () => {
    expect(decideDeployMigration({ VERCEL_ENV: "production", DATABASE_URL_MIGRATIONS: URL })).toEqual({
      action: "migrate",
    });
  });

  it("producción sin conexión detiene el despliegue", () => {
    expect(decideDeployMigration({ VERCEL_ENV: "production" }).action).toBe("fail");
  });

  it("el ambiente de pruebas (develop) migra", () => {
    const env = { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "develop", DATABASE_URL_MIGRATIONS: URL };
    expect(decideDeployMigration(env)).toEqual({ action: "migrate" });
  });

  it("la vista previa de un PR no toca la base de pruebas", () => {
    const env = { VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "datos/productos", DATABASE_URL_MIGRATIONS: URL };
    const decision = decideDeployMigration(env);
    expect(decision.action).toBe("skip");
    expect(decision).toMatchObject({ reason: expect.stringContaining("datos/productos") });
  });

  it("develop sin conexión sigue sin migrar", () => {
    expect(decideDeployMigration({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "develop" }).action).toBe("skip");
  });

  it("fuera de Vercel migra solo si hay conexión", () => {
    expect(decideDeployMigration({ DATABASE_URL_MIGRATIONS: URL })).toEqual({ action: "migrate" });
    expect(decideDeployMigration({}).action).toBe("skip");
  });
});
