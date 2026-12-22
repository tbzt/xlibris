// Tomes manquants d'une série (S16). Fonctions pures.
//
// Une série = même type et même nom de série (meta.serie, casse et accents ignorés). Seuls les tomes
// numérotés simplement comptent (« 3 », « 03 », « T3 », « tome 3 ») ; hors-série et intégrales sont ignorés.

import { isMusicType } from './catalog.js';
import { normalize } from './search.js';
import { MANUAL_SOURCE } from './item-edit.js';

const MAX_TOME = 300; // au-delà : numéro douteux (année, référence), ignoré

/** Numéro de tome, ou null s'il n'est pas un simple nombre. */
export function tomeNumber(tome) {
  const match = String(tome ?? '').trim().match(/^(?:t(?:ome)?\.?\s*)?0*(\d{1,3})$/i);
  if (!match) return null;
  const number = Number(match[1]);
  return number >= 1 && number <= MAX_TOME ? number : null;
}

/** Clé d'une série (type et nom), ou null hors série. */
export const seriesId = ({ type, meta }) => (meta.serie?.trim() ? `${type}\u0000${normalize(meta.serie).replace(/\s+/g, ' ').trim()}` : null);

/** Nom le plus fréquent d'une série (orthographes diverses). */
function commonName(items) {
  const counts = new Map();
  for (const { meta } of items) counts.set(meta.serie.trim(), (counts.get(meta.serie.trim()) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'))[0][0];
}

/**
 * Séries où il manque des tomes entre 1 et le plus grand possédé ou souhaité :
 * [{ key, type, serie, possedes: [n], wishlist: [n], attendus: [n], manquants: [n], modele }], par nom.
 * modele : un volume de la série, pour préremplir l'ajout en wishlist.
 */
export function missingTomes(items) {
  const groups = new Map();
  for (const item of items) {
    const key = seriesId(item);
    if (!key || tomeNumber(item.meta.tome) == null) continue;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const result = [];
  for (const [key, members] of groups) {
    const numbers = (possession) => [...new Set(members.filter((item) => item.possession === possession)
      .map(({ meta }) => tomeNumber(meta.tome)))].sort((a, b) => a - b);
    const possedes = numbers('possede');
    const wishlist = numbers('wishlist');
    const attendus = numbers('attendu'); // S57 : commandés, donc ni possédés ni manquants
    const known = new Set([...possedes, ...wishlist, ...attendus]);
    const max = Math.max(...known);
    const manquants = Array.from({ length: max }, (_, index) => index + 1).filter((n) => !known.has(n));
    if (!manquants.length || !possedes.length) continue;
    const modele = members.find(({ possession }) => possession === 'possede');
    result.push({ key, type: modele.type, serie: commonName(members), possedes, wishlist, attendus, manquants, modele });
  }
  return result.sort((a, b) => a.serie.localeCompare(b.serie, 'fr'));
}

/**
 * État des séries auxquelles appartiennent les volumes matches (mode Vérifier, S20), d'après tous les volumes items :
 * [{ serie, type, possedes: [n], wishlist: [n], attendus: [n], manquants: [n] }], par nom. Seuls les tomes numérotés comptent.
 */
export function seriesHoldings(items, matches) {
  const keys = new Set(matches.map(seriesId).filter(Boolean));
  const result = [];
  for (const key of keys) {
    const members = items.filter((item) => seriesId(item) === key && tomeNumber(item.meta.tome) != null);
    if (!members.length) continue;
    const numbers = (possession) => [...new Set(members.filter((item) => item.possession === possession)
      .map(({ meta }) => tomeNumber(meta.tome)))].sort((a, b) => a - b);
    const possedes = numbers('possede');
    const wishlist = numbers('wishlist');
    const attendus = numbers('attendu'); // S57 : commandés, donc ni possédés ni manquants
    const known = new Set([...possedes, ...wishlist, ...attendus]);
    const manquants = Array.from({ length: Math.max(...known) }, (_, index) => index + 1).filter((n) => !known.has(n));
    result.push({ serie: commonName(members), type: members[0].type, possedes, wishlist, attendus, manquants });
  }
  return result.sort((a, b) => a.serie.localeCompare(b.serie, 'fr'));
}

const MAX_RESERVED = 12; // au-delà, l'étagère ne serait plus que des trous : le compte est dans la fiche et l'Entretien

/**
 * Places réservées sur l'étagère (S48) : Map clé de série → [{ manquant, modele } | volume en wishlist ou attendu]. Un tome souhaité
 * garde sa place à côté des tomes possédés. Rien pour une série dont on ne possède aucun tome.
 */
export function reservedPlaces(items) {
  const places = new Map();
  for (const { key, manquants, modele } of missingTomes(items)) {
    if (manquants.length <= MAX_RESERVED) places.set(key, manquants.map((manquant) => ({ manquant, modele })));
  }
  const owned = new Set(items.filter(({ possession, meta }) => possession === 'possede' && tomeNumber(meta.tome) != null).map(seriesId));
  for (const item of items) {
    const key = ['wishlist', 'attendu'].includes(item.possession) && tomeNumber(item.meta.tome) != null ? seriesId(item) : null;
    if (key && owned.has(key)) places.set(key, [...(places.get(key) ?? []), item]);
  }
  return places;
}

/** Volumes d'une série, dans leur ordre, avec les places réservées à leur rang ; un tome déjà là n'est pas doublé. */
export function withReserved(items, places) {
  if (!places?.length) return items;
  const rank = (entry) => entry.manquant ?? tomeNumber(entry.meta.tome) ?? Infinity; // hors-série et intégrales à la fin
  const present = new Set(items.map(rank));
  const result = [...items];
  for (const place of places.filter((entry) => !present.has(rank(entry))).sort((a, b) => rank(a) - rank(b))) {
    const index = result.findIndex((entry) => rank(entry) > rank(place));
    result.splice(index < 0 ? result.length : index, 0, place);
  }
  return result;
}

/** « 1, 3 à 5, 8 » : suite de numéros lisible. */
export function formatNumbers(numbers) {
  const parts = [];
  for (let index = 0; index < numbers.length; index += 1) {
    let end = index;
    while (numbers[end + 1] === numbers[end] + 1) end += 1;
    if (end - index >= 2) parts.push(`${numbers[index]} à ${numbers[end]}`);
    else parts.push(...numbers.slice(index, end + 1).map(String));
    index = end;
  }
  return parts.join(', ');
}

/** Volume de wishlist pour un tome manquant, d'après un volume de la même série (sans id : addItem le donne). */
export function wishlistTome(modele, number, date) {
  const { meta } = modele;
  return {
    type: modele.type,
    possession: 'wishlist',
    supports: modele.supports.includes('papier') ? ['papier'] : [...modele.supports],
    meta: {
      titre: meta.serie.trim(),
      serie: meta.serie.trim(),
      tome: String(number),
      ...(meta.auteurs?.length ? { auteurs: [...meta.auteurs] } : {}),
      ...(meta.editeur ? { editeur: meta.editeur } : {}),
      ...(meta.langue ? { langue: meta.langue } : {}),
    },
    ...(modele.univers ? { univers: { ...modele.univers } } : {}),
    ...(!isMusicType(modele.type) ? { lecture: { statut: null } } : {}),
    sources: [{ nom: MANUAL_SOURCE, date, champs: ['titre', 'serie', 'tome', 'auteurs', 'editeur'] }],
  };
}
