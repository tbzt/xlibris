// Recherche plein texte et filtres de la collection.

import { cleanCode, parseCode } from './isbn.js';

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
  jdr: (item, value) => item.jdr?.etats?.includes(value) ?? false,
  pret: (item, value) => (item.prets?.some(({ rendu }) => !rendu) ?? false) === (value === 'oui'),
};

/** criteria : { query, type, possession, support, statut, jdr, pret ('oui' | 'non') } ; une valeur vide n'a pas d'effet. */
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

/** Forme canonique d'un code : ISBN-13, ou EAN-13 (un UPC-A reçoit le zéro initial). */
function canonicalCode(value) {
  const parsed = parseCode(value);
  if (!parsed) return cleanCode(value);
  if (parsed.kind === 'isbn') return parsed.isbn13;
  return parsed.kind === 'upc' ? `0${parsed.code}` : parsed.code;
}

/** Items portant ce code (ISBN-10 ou 13, EAN, UPC), quelle que soit sa forme. */
export function findByCode(items, input) {
  const target = canonicalCode(input);
  if (!target) return [];
  return items.filter(({ ids }) => [ids?.isbn, ids?.ean].some((value) => value && canonicalCode(value) === target));
}
