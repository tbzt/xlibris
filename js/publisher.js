// Éditeur probable d'un ISBN inconnu des sources, d'après les volumes de la collection qui partagent son préfixe
// d'éditeur. Les tranches viennent de l'Agence internationale de l'ISBN (docs/samples/isbn-ranges-fr.xml,
// relevé du 2026-12-20) : groupes francophones 978-2 et 979-10 seulement ; un autre ISBN n'a pas de préfixe.

import { parseCode } from './isbn.js';

/** Par groupe : [début, fin, longueur du préfixe d'éditeur] sur les 7 chiffres qui suivent le groupe. */
const RANGES = {
  9782: [
    [0, 1999999, 2], [2000000, 3499999, 3], [3500000, 3999999, 5], [4000000, 4869999, 3], [4870000, 4949999, 6],
    [4950000, 4959999, 3], [4960000, 4966999, 4], [4967000, 4969999, 5], [4970000, 5279999, 3], [5280000, 5299999, 4],
    [5300000, 6999999, 3], [7000000, 8399999, 4], [8400000, 8999999, 5], [9000000, 9197999, 6], [9198000, 9198099, 5],
    [9198100, 9199429, 6], [9199430, 9199689, 7], [9199690, 9499999, 6], [9500000, 9999999, 7],
  ],
  97910: [[0, 1999999, 2], [2000000, 6999999, 3], [7000000, 8999999, 4], [9000000, 9759999, 5], [9760000, 9999999, 6]],
};

/** « 9782386781421 » → « 978-2-38678 » ; null hors des groupes francophones ou d'une tranche attribuée. */
export function registrantPrefix(code) {
  const parsed = parseCode(code ?? '');
  if (parsed?.kind !== 'isbn') return null;
  const isbn = parsed.isbn13;
  const group = isbn.startsWith('97910') ? '97910' : isbn.startsWith('9782') ? '9782' : null;
  if (!group) return null;
  const rest = isbn.slice(group.length);
  const seven = Number(rest.slice(0, 7).padEnd(7, '0'));
  const length = RANGES[group].find(([from, to]) => seven >= from && seven <= to)?.[2];
  if (!length || length > rest.length - 2) return null; // au moins un chiffre de titre et la clé
  return `${group.slice(0, 3)}-${group.slice(3)}-${rest.slice(0, length)}`;
}

/**
 * Éditeur le plus fréquent parmi les volumes de même préfixe : { editeur, prefixe, volumes } ou null.
 * Une égalité entre deux éditeurs ne donne rien (pas de choix arbitraire).
 */
export function probablePublisher(items, code) {
  const prefix = registrantPrefix(code);
  if (!prefix) return null;
  const counts = new Map();
  for (const { ids, meta } of items) {
    const name = meta?.editeur?.trim();
    if (!name || !ids?.isbn || registrantPrefix(ids.isbn) !== prefix) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[1]?.[1] === ranked[0][1]) return null;
  return { editeur: ranked[0][0], prefixe: prefix, volumes: ranked[0][1] };
}
