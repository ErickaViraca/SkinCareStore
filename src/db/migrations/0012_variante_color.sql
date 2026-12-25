-- Color de la variante (decisión 44): vacío = no aplica, 'untinted' = sin color, 'tinted' = con color.
ALTER TABLE "product_variants" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_color_known" CHECK ("product_variants"."color" IS NULL OR "product_variants"."color" IN ('untinted', 'tinted'));--> statement-breakpoint
-- Las variantes que ya tienen tono pasan a "con color", para cumplir la regla de abajo.
UPDATE "product_variants" SET "color" = 'tinted' WHERE "shade" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_shade_matches_color" CHECK (("product_variants"."color" = 'tinted' AND "product_variants"."shade" IS NOT NULL) OR ("product_variants"."color" IS DISTINCT FROM 'tinted' AND "product_variants"."shade" IS NULL));