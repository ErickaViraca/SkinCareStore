-- Catálogo inicial: marcas y categorías tomadas del Excel "CREMAS" (docs/ESPECIFICACION.md §9).
-- Es idempotente: si una marca o categoría ya existe (mismo nombre o mismo slug), no se duplica ni se cambia.
-- Los slugs coinciden con slugify() de src/domain/slug.ts (lo comprueba tests/integration/db/catalog-seed.test.ts).

-- Marcas.
INSERT INTO brands (name, slug)
VALUES
  ('ISDIN', 'isdin'),
  ('Eucerin', 'eucerin'),
  ('La Roche-Posay', 'la-roche-posay'),
  ('Vichy', 'vichy'),
  ('Nivea', 'nivea'),
  ('Dermaglós', 'dermaglos'),
  ('Neutrogena', 'neutrogena'),
  ('Avène', 'avene'),
  ('L''Oréal Paris', 'l-oreal-paris'),
  ('Garnier', 'garnier'),
  ('CeraVe', 'cerave'),
  ('SVR', 'svr'),
  ('Cetaphil', 'cetaphil'),
  ('Bioderma', 'bioderma'),
  ('Dr. Althea', 'dr-althea'),
  ('Umbrella', 'umbrella'),
  ('Heliocare', 'heliocare')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- Categorías principales.
INSERT INTO categories (name, slug)
VALUES
  ('Protección solar', 'proteccion-solar'),
  ('Limpieza facial', 'limpieza-facial'),
  ('Sérums', 'serums'),
  ('Hidratación y tratamiento', 'hidratacion-y-tratamiento'),
  ('Cuidado del cabello', 'cuidado-del-cabello'),
  ('Kits y packs', 'kits-y-packs')
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- Subcategorías (un solo nivel), dentro de su categoría principal.
INSERT INTO categories (name, slug, parent_id)
SELECT child.name, child.slug, parent.id
FROM (
  VALUES
    ('Protector facial', 'protector-facial', 'proteccion-solar'),
    ('Protector corporal', 'protector-corporal', 'proteccion-solar'),
    ('Protector infantil', 'protector-infantil', 'proteccion-solar'),
    ('Cuidado facial', 'cuidado-facial', 'hidratacion-y-tratamiento'),
    ('Cuidado corporal', 'cuidado-corporal', 'hidratacion-y-tratamiento')
) AS child (name, slug, parent_slug)
JOIN categories AS parent ON parent.slug = child.parent_slug AND parent.parent_id IS NULL
ON CONFLICT DO NOTHING;
