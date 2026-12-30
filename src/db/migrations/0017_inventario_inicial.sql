-- Inventario inicial (decisión 50): compra sin proveedor ni pago, una sola vigente.
CREATE TYPE "public"."purchase_kind" AS ENUM('purchase', 'initial');--> statement-breakpoint
ALTER TABLE "purchases" ALTER COLUMN "supplier_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "kind" "purchase_kind" DEFAULT 'purchase' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "purchases_one_initial" ON "purchases" USING btree ("kind") WHERE "purchases"."kind" = 'initial' AND "purchases"."status" = 'registered';--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_supplier_matches_kind" CHECK (("purchases"."kind" = 'initial') = ("purchases"."supplier_id" IS NULL));