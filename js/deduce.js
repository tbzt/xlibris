// Genre déduit des autres volumes de la bibliothèque (S54). Fonctions pures. Une valeur déduite est marquée comme telle dans
// la provenance (« deduit: true », CLAUDE.md) et se corrige comme une autre.

import { normalize } from './search.js';

export const DEDUCED_SOURCE = 'vos-volumes';
const AUTHOR_VOLUMES = 2; // un seul autre livre ne dit pas le genre d'un auteur

const key = (text) => normalize(text ?? '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Rayon de lecture commun : un genre passe d'un tome à l'autre, pas d'un disque à un livre. */
const sameKind = (a, b) => a.type === b.type;

/** Genre porté par tous ces volumes, ou null s'ils n'en ont pas, ou pas le même. */
function unanimous(items) {
  const genres = new Map(items.map(({ meta }) => meta.genre?.trim()).filter(Boolean).map((genre) => [key(genre), genre]));
  return genres.size === 1 ? [...genres.values()][0] : null;
}

/**
 * Genre probable d'un volume sans genre : celui de sa série ou de sa gamme, sinon celui de son auteur (deux autres volumes au
 * moins), à condition que tous s'accordent. Retour : { genre, nombre, raison } ou null. sure : série ou gamme.
 */
export function deduceGenre(item, items) {
  if (item.meta.genre?.trim()) return null;
  const others = items.filter((other) => other.id !== item.id && sameKind(other, item) && other.meta.genre?.trim());
  for (const [field, label] of [['serie', 'de la série'], ['gamme', 'de la gamme']]) {
    const name = key(item.meta[field]);
    if (!name) continue;
    const family = others.filter(({ meta }) => key(meta[field]) === name);
    const genre = unanimous(family);
    if (genre) return { genre, nombre: family.length, sure: true, raison: `${label} « ${item.meta[field].trim()} »` };
  }
  const author = item.meta.auteurs?.[0];
  if (!key(author)) return null;
  const books = others.filter(({ meta }) => (meta.auteurs ?? []).some((name) => key(name) === key(author)));
  const genre = books.length >= AUTHOR_VOLUMES ? unanimous(books) : null;
  return genre ? { genre, nombre: books.length, sure: false, raison: `de ${author}` } : null;
}

/** Pose le genre déduit ; la provenance le dit déduit. */
export function withDeducedGenre(item, { genre }, date) {
  const sources = (item.sources ?? []).filter(({ nom }) => nom !== DEDUCED_SOURCE);
  return { ...item, meta: { ...item.meta, genre }, sources: [...sources, { nom: DEDUCED_SOURCE, date, champs: ['genre'], deduit: true }] };
}

/**
 * Nouveau volume (S54) : genre de sa série ou de sa gamme, et nom de série écrit comme dans la bibliothèque (« les aventures
 * de tintin » rejoint « Les Aventures de Tintin »).
 */
export function inFamily(item, items, date) {
  let next = item;
  for (const field of ['serie', 'gamme']) {
    const name = key(next.meta[field]);
    const known = name && items.find((other) => sameKind(other, next) && key(other.meta[field]) === name)?.meta[field].trim();
    if (known && known !== next.meta[field]) next = { ...next, meta: { ...next.meta, [field]: known } };
  }
  const deduced = deduceGenre(next, items);
  return deduced?.sure ? withDeducedGenre(next, deduced, date) : next;
}
