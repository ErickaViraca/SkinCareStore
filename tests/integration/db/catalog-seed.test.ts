import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { slugify } from "@/domain/slug";

import { MIGRATIONS_FOLDER, type TestDatabase, createTestDatabase } from "../../helpers/pglite";

const MIGRATION = readFileSync(join(MIGRATIONS_FOLDER, "0011_catalogo_inicial.sql"), "utf8");

const BRANDS = [
  "Avène",
  "Bioderma",
  "CeraVe",
  "Cetaphil",
  "Dermaglós",
  "Dr. Althea",
  "Eucerin",
  "Garnier",
  "Heliocare",
  "ISDIN",
  "L'Oréal Paris",
  "La Roche-Posay",
  "Neutrogena",
  "Nivea",
  "SVR",
  "Umbrella",
  "Vichy",
];

const CATEGORIES: readonly (readonly [string, string | null])[] = [
  ["Cuidado corporal", "Hidratación y tratamiento"],
  ["Cuidado del cabello", null],
  ["Cuidado facial", "Hidratación y tratamiento"],
  ["Hidratación y tratamiento", null],
  ["Kits y packs", null],
  ["Limpieza facial", null],
  ["Protección solar", null],
  ["Protector corporal", "Protección solar"],
  ["Protector facial", "Protección solar"],
  ["Protector infantil", "Protección solar"],
  ["Sérums", null],
];

interface Row {
  readonly name: string;
  readonly slug: string;
}

interface CategoryRow extends Row {
  readonly parent: string | null;
}

async function listBrands(t: TestDatabase): Promise<Row[]> {
  const { rows } = await t.client.query<Row>("SELECT name, slug FROM brands ORDER BY name");
  return rows;
}

async function listCategories(t: TestDatabase): Promise<CategoryRow[]> {
  const { rows } = await t.client.query<CategoryRow>(
    "SELECT c.name, c.slug, p.name AS parent FROM categories c LEFT JOIN categories p ON p.id = c.parent_id ORDER BY c.name",
  );
  return rows;
}

describe("catálogo inicial (migración 0011)", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase({ keepCatalogSeed: true });
  });

  afterAll(async () => {
    await t.close();
  });

  it("crea las 17 marcas del Excel con los nombres corregidos", async () => {
    expect((await listBrands(t)).map((brand) => brand.name)).toEqual(BRANDS);
  });

  it("crea las categorías con un solo nivel de subcategorías", async () => {
    const rows = await listCategories(t);
    expect(rows.map((row) => [row.name, row.parent])).toEqual(CATEGORIES);
  });

  it("usa los mismos slugs que el panel", async () => {
    const rows = [...(await listBrands(t)), ...(await listCategories(t))];
    for (const row of rows) {
      expect(row.slug).toBe(slugify(row.name));
    }
  });

  it("no duplica nada si se aplica otra vez", async () => {
    await t.client.exec(MIGRATION);
    expect(await listBrands(t)).toHaveLength(BRANDS.length);
    expect(await listCategories(t)).toHaveLength(CATEGORIES.length);
  });
});

describe("catálogo inicial sobre datos cargados a mano", () => {
  let t: TestDatabase;

  beforeAll(async () => {
    t = await createTestDatabase();
  });

  afterAll(async () => {
    await t.close();
  });

  it("respeta lo que ya existe y solo agrega lo que falta", async () => {
    await t.client.exec(`
      INSERT INTO brands (name, slug) VALUES ('Eucerin Bolivia', 'eucerin'), ('Mi Marca', 'mi-marca');
      INSERT INTO categories (name, slug) VALUES ('Solares', 'proteccion-solar');
    `);

    await t.client.exec(MIGRATION);

    const brands = await listBrands(t);
    expect(brands).toContainEqual({ name: "Eucerin Bolivia", slug: "eucerin" });
    expect(brands).toContainEqual({ name: "Mi Marca", slug: "mi-marca" });
    expect(brands.some((brand) => brand.name === "Eucerin")).toBe(false);
    expect(brands).toHaveLength(BRANDS.length + 1);

    const categories = await listCategories(t);
    expect(categories).toContainEqual({ name: "Solares", slug: "proteccion-solar", parent: null });
    expect(categories).toContainEqual({ name: "Protector facial", slug: "protector-facial", parent: "Solares" });
    expect(categories).toHaveLength(CATEGORIES.length);
  });
});
