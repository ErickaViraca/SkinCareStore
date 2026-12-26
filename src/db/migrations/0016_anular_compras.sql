-- Anular compras (decisión 49): motivo conocido, comentario obligatorio con "Otro" y cuenta a la que volvió el dinero de la tienda.
ALTER TABLE "purchases" ADD COLUMN "void_comment" text;--> statement-breakpoint
ALTER TABLE "purchases" ADD COLUMN "refund_account_id" uuid;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_refund_account_id_money_accounts_id_fk" FOREIGN KEY ("refund_account_id") REFERENCES "public"."money_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_void_reason_known" CHECK (("purchases"."status" = 'voided' AND "purchases"."void_reason" IN ('not_arrived', 'entry_error', 'other'))
       OR ("purchases"."status" = 'registered' AND "purchases"."void_reason" IS NULL));--> statement-breakpoint
ALTER TABLE "purchases" ADD CONSTRAINT "purchases_void_other_needs_comment" CHECK ("purchases"."void_reason" IS DISTINCT FROM 'other' OR btrim(coalesce("purchases"."void_comment", '')) <> '');