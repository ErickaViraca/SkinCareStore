/**
 * Cuándo un despliegue de Vercel aplica las migraciones (scripts/migrate-on-deploy.ts).
 *
 * - Producción (`main`): siempre, y la conexión es obligatoria.
 * - Ambiente de pruebas (rama `develop`): siempre que haya conexión.
 * - Vistas previas de otros PR: nunca. Usan la base de pruebas, pero un cambio
 *   que todavía no se aprobó no debe modificarla; se aplica al hacer merge a `develop`.
 * - Fuera de Vercel: si hay conexión.
 */

/** Rama del ambiente de pruebas (AGENTS.md, "Ambientes"). */
const STAGING_BRANCH = "develop";

export type MigrationDecision =
  | { readonly action: "migrate" }
  | { readonly action: "skip"; readonly reason: string }
  | { readonly action: "fail"; readonly reason: string };

type Env = Readonly<Record<string, string | undefined>>;

/** Decide si migrar, saltar o detener el despliegue, según el ambiente y la rama. */
export function decideDeployMigration(env: Env): MigrationDecision {
  const environment = env.VERCEL_ENV ?? "local";
  const hasUrl = Boolean(env.DATABASE_URL_MIGRATIONS);

  if (environment === "production") {
    return hasUrl
      ? { action: "migrate" }
      : { action: "fail", reason: "Falta DATABASE_URL_MIGRATIONS en producción: no se puede desplegar sin migrar." };
  }

  if (environment === "preview" && env.VERCEL_GIT_COMMIT_REF !== STAGING_BRANCH) {
    return {
      action: "skip",
      reason: `Vista previa de la rama "${env.VERCEL_GIT_COMMIT_REF ?? "?"}": las migraciones se aplican al hacer merge a ${STAGING_BRANCH}.`,
    };
  }

  return hasUrl
    ? { action: "migrate" }
    : { action: "skip", reason: `Sin DATABASE_URL_MIGRATIONS (${environment}): no se aplican migraciones.` };
}
