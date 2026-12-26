import { describe, expect, it } from "vitest";

import { duplicateNameMessage, findNameConflict } from "@/components/catalog/duplicate-name";

const BRANDS = [
  { id: "1", name: "ISDIN", archived: false },
  { id: "2", name: "La Roche-Posay", archived: false },
  { id: "3", name: "Avène", archived: true },
];

describe("findNameConflict", () => {
  it("encuentra el mismo nombre aunque cambien mayúsculas, tildes o espacios", () => {
    expect(findNameConflict("isdin", BRANDS)?.id).toBe("1");
    expect(findNameConflict("  la roche posay ", BRANDS)?.id).toBe("2");
    expect(findNameConflict("Avene", BRANDS)?.id).toBe("3");
  });

  it("un nombre nuevo o vacío no choca", () => {
    expect(findNameConflict("Eucerin", BRANDS)).toBeUndefined();
    expect(findNameConflict("   ", BRANDS)).toBeUndefined();
  });

  it("al editar, la marca puede conservar su propio nombre", () => {
    expect(findNameConflict("Isdin", BRANDS, "1")).toBeUndefined();
    expect(findNameConflict("ISDIN", BRANDS, "2")?.id).toBe("1");
  });
});

describe("duplicateNameMessage", () => {
  it("avisa el nombre que ya existe", () => {
    expect(duplicateNameMessage("marca", "isdin", BRANDS)).toBe("Ya existe la marca “ISDIN”.");
  });

  it("si está archivada, sugiere reactivarla", () => {
    expect(duplicateNameMessage("marca", "Avene", BRANDS)).toBe(
      "Ya existe la marca archivada “Avène”. Reactívala en vez de crear otra.",
    );
  });

  it("sin choque no hay mensaje", () => {
    expect(duplicateNameMessage("categoría", "Sérums", BRANDS)).toBeNull();
  });

  it("con sustantivo masculino usa el artículo y el género correctos", () => {
    expect(duplicateNameMessage({ word: "proveedor", gender: "m" }, "Avene", BRANDS)).toBe(
      "Ya existe el proveedor archivado “Avène”. Reactívalo en vez de crear otro.",
    );
    expect(duplicateNameMessage({ word: "proveedor", gender: "m" }, "isdin", BRANDS)).toBe(
      "Ya existe el proveedor “ISDIN”.",
    );
  });
});
