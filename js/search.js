// Recherche plein texte et filtres de la collection.

/** Minuscules, sans accents ni apostrophes : base de toute comparaison de textes. */
export const normalize = (text) => text
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .replace(/[’']/g, ' ')
  .toLowerCase();

function searchableText({ meta, univers, ids }) {
  return normalize([
    meta.titre, meta.sousTitre, meta.serie, meta.gamme, meta.collection, meta.editeur,
    ...(meta.auteurs ?? []), univers?.valeur, ids?.isbn, ids?.ean,
  ].filter(Boolean).join(' '));
}

const matchers = {
  type: (item, value) => item.type === value,
  possession: (item, value) => item.possession === value,
  support: (item, value) => item.supports.includes(value),
  statut: (item, value) => item.lecture?.statut === value,
};

/** criteria : { query, type, possession, support, statut } ; une valeur vide n'a pas d'effet. */
export function filterItems(items, { query = '', ...filters }) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const active = Object.entries(filters).filter(([, value]) => value);
  return items.filter((item) => {
    if (!active.every(([name, value]) => matchers[name](item, value))) return false;
    if (!words.length) return true;
    const text = searchableText(item);
    return words.every((word) => text.includes(word));
  });
}
