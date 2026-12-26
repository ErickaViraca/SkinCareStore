-- Proveedores (§3.3): el nombre no se repite (sin importar mayúsculas ni espacios) y no puede quedar vacío.
CREATE UNIQUE INDEX "suppliers_name_unique" ON "suppliers" USING btree (lower(btrim("name")));--> statement-breakpoint
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_name_not_blank" CHECK (btrim("suppliers"."name") <> '');