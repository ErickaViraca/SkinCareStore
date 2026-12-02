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

/** Mensaje para la usuaria, o `null` si el nombre está libre. */
export function duplicateNameMessage(
  noun: string,
  name: string,
  items: readonly NamedItem[],
  excludeId?: string,
): string | null {
  const conflict = findNameConflict(name, items, excludeId);
  if (!conflict) return null;
  return conflict.archived
    ? `Ya existe la ${noun} archivada “${conflict.name}”. Reactívala en vez de crear otra.`
    : `Ya existe la ${noun} “${conflict.name}”.`;
}
