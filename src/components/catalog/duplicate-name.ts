import { slugify } from "@/domain/slug";

interface NamedItem {
  readonly id: string;
  readonly name: string;
  readonly archived: boolean;
}

/**
 * Busca otra marca o categoría que choque con el nombre escrito.
 * Compara como la base: dos nombres chocan si dan el mismo slug
 * ("Isdin", "ISDIN" e "isdin " son el mismo). Incluye las archivadas.
 * `excludeId` es la que se está editando (puede conservar su nombre).
 */
export function findNameConflict<T extends NamedItem>(
  name: string,
  items: readonly T[],
  excludeId?: string,
): T | undefined {
  const slug = slugify(name);
  if (slug === "") return undefined;
  return items.find((item) => item.id !== excludeId && slugify(item.name) === slug);
}

/** Sustantivo del aviso: "marca" (femenino) o, si es masculino, `{ word: "proveedor", gender: "m" }`. */
type Noun = string | { readonly word: string; readonly gender: "f" | "m" };

/** Mensaje para la usuaria, o `null` si el nombre está libre. */
export function duplicateNameMessage(
  noun: Noun,
  name: string,
  items: readonly NamedItem[],
  excludeId?: string,
): string | null {
  const conflict = findNameConflict(name, items, excludeId);
  if (!conflict) return null;
  const { word, gender } = typeof noun === "string" ? { word: noun, gender: "f" } : noun;
  const [article, archived, pronoun, other] =
    gender === "m" ? ["el", "archivado", "lo", "otro"] : ["la", "archivada", "la", "otra"];
  return conflict.archived
    ? `Ya existe ${article} ${word} ${archived} “${conflict.name}”. Reactíva${pronoun} en vez de crear ${other}.`
    : `Ya existe ${article} ${word} “${conflict.name}”.`;
}
