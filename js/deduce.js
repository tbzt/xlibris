// Genre déduit des autres volumes de la bibliothèque (S54). Fonctions pures. Une valeur déduite est marquée comme telle dans
// la provenance (« deduit: true », CLAUDE.md) et se corrige comme une autre.

import { cleanStyles } from './genre.js';
import { printed } from './media.js';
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

/** Volumes qui ont un genre, par catégorie et par série, gamme ou auteur (S59) : préparé une fois pour toute la bibliothèque. */
export function genreIndex(items) {
  const index = new Map();
  for (const item of items) {
    if (!item.meta.genre?.trim()) continue;
    const { serie, gamme, auteurs = [] } = item.meta;
    for (const entry of new Set([['serie', serie], ['gamme', gamme], ...auteurs.map((name) => ['auteur', name])]
      .filter(([, name]) => key(name)).map(([field, name]) => `${item.type}|${field}|${key(name)}`))) {
      if (!index.has(entry)) index.set(entry, []);
      index.get(entry).push(item);
    }
  }
  return index;
}

/**
 * Genre probable d'un volume sans genre : celui de sa série ou de sa gamme, sinon celui de son auteur (deux autres volumes au
 * moins), à condition que tous s'accordent. Retour : { genre, nombre, raison } ou null. sure : série ou gamme.
 * index : genreIndex(items), à passer quand on interroge beaucoup de volumes.
 */
export function deduceGenre(item, items, index = genreIndex(items)) {
  if (item.meta.genre?.trim()) return null;
  const others = (field, name) => (index.get(`${item.type}|${field}|${key(name)}`) ?? []).filter(({ id }) => id !== item.id);
  for (const [field, label] of [['serie', 'de la série'], ['gamme', 'de la gamme']]) {
    if (!key(item.meta[field])) continue;
    const family = others(field, item.meta[field]);
    const genre = unanimous(family);
    if (genre) return { genre, nombre: family.length, sure: true, raison: `${label} « ${item.meta[field].trim()} »` };
  }
  const author = item.meta.auteurs?.[0];
  if (!key(author)) return null;
  const books = others('auteur', author);
  const genre = books.length >= AUTHOR_VOLUMES ? unanimous(books) : null;
  return genre ? { genre, nombre: books.length, sure: false, raison: `de ${author}` } : null;
}

/** Pose des valeurs déduites ; la provenance les dit déduites, à côté de celles qui l'étaient déjà. */
function withDeduced(item, fields, date) {
  const sources = (item.sources ?? []).filter(({ nom }) => nom !== DEDUCED_SOURCE);
  const before = item.sources?.find(({ nom }) => nom === DEDUCED_SOURCE)?.champs ?? [];
  return { ...item, meta: { ...item.meta, ...fields }, sources: [...sources, { nom: DEDUCED_SOURCE, date, champs: [...new Set([...before, ...Object.keys(fields)])], deduit: true }] };
}
export const withDeducedGenre = (item, { genre }, date) => withDeduced(item, { genre }, date);
export const withDeducedStyles = (item, { styles }, date) => withDeduced(item, { styles }, date);

/** Volumes qui ont des styles, par catégorie et par série ou gamme (S118). */
export function styleIndex(items) {
  const index = new Map();
  for (const item of items) {
    if (!printed(item.type) || !item.meta.styles?.length) continue;
    for (const field of ['serie', 'gamme']) {
      const name = key(item.meta[field]);
      if (!name) continue;
      const entry = `${item.type}|${field}|${name}`;
      if (!index.has(entry)) index.set(entry, []);
      index.get(entry).push(item);
    }
  }
  return index;
}

/** Styles probables d'un volume qui n'en a pas : ceux que portent tous les volumes à styles de sa série, sinon de sa gamme. Jamais d'après l'auteur. */
export function deduceStyles(item, items, index = styleIndex(items)) {
  if (!printed(item.type) || item.meta.styles?.length) return null;
  for (const [field, label] of [['serie', 'de la série'], ['gamme', 'de la gamme']]) {
    const family = key(item.meta[field]) ? (index.get(`${item.type}|${field}|${key(item.meta[field])}`) ?? []).filter(({ id }) => id !== item.id) : [];
    if (!family.length) continue;
    const shared = cleanStyles(family[0].meta.styles.filter((style) => family.every(({ meta }) => meta.styles.some((other) => key(other) === key(style)))), item.meta.genre);
    if (shared) return { styles: shared, nombre: family.length, raison: `${label} « ${item.meta[field].trim()} »` };
  }
  return null;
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
  if (deduced?.sure) next = withDeducedGenre(next, deduced, date);
  const styles = deduceStyles(next, items); // S118
  return styles ? withDeducedStyles(next, styles, date) : next;
}
