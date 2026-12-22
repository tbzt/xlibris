// Recherche plein texte et filtres de la collection.

import { cleanCode, parseCode } from './isbn.js';
import { SUPPORT_LABELS, categoryOf, rayonOf } from './catalog.js';
import { dueBorrows } from './borrow.js';
import { listenedRecently } from './reading.js';
import { tomeNumber } from './series.js';

/** Minuscules, sans accents, ligatures ni apostrophes (« Cœur » = « coeur », S44) : base de toute comparaison de textes. */
export const normalize = (text) => text
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .replace(/[’']/g, ' ')
  .toLowerCase()
  .replace(/œ/g, 'oe')
  .replace(/æ/g, 'ae');

function searchableText(item) {
  const { meta, univers, etiquettes, manuel, supports } = item;
  return normalize([
    meta.titre, meta.sousTitre, meta.titreOriginal, meta.serie, meta.gamme, meta.edition, meta.collection, meta.editeur, meta.genre, ...(meta.styles ?? []),
    ...(meta.auteurs ?? []), univers?.valeur, ...(etiquettes ?? []), manuel?.emplacement, item.emprunt?.lieu,
    // S27 : « manga », « vinyle », « blu-ray » trouvent la catégorie et le support.
    categoryOf(item).label, ...(supports ?? []).map((support) => SUPPORT_LABELS[support]),
  ].filter(Boolean).join(' '));
}

const matchers = {
  // S27 : rayon, et catégorie par clé (« bd ») ou par nom affiché (« Roman », forme d'un livre).
  rayon: (item, value) => rayonOf(item) === value,
  type: (item, value) => item.type === value || categoryOf(item).label === value,
  // « Chez moi » (S33, revue n° 2, R1) : possédés et emprunts encore à la maison ; vue par défaut de la Collection.
  possession: (item, value) => (value === 'chez_moi' ? item.possession === 'possede' || (item.possession === 'emprunte' && Boolean(item.emprunt) && !item.emprunt.rendu) : item.possession === value),
  support: (item, value) => item.supports.includes(value),
  statut: (item, value) => item.lecture?.statut === value,
  jdr: (item, value) => item.jdr?.etats?.includes(value) ?? false,
  // Emprunts à la médiathèque (S29) : chez moi (pas encore rendus), rendus, ou à rendre bientôt et en retard (S49).
  emprunt: (item, value) => (value === 'a_rendre' ? dueBorrows([item], new Date().toISOString().slice(0, 10)).length > 0 : item.possession === 'emprunte' && Boolean(item.emprunt) && (value === 'rendu') === Boolean(item.emprunt.rendu)),
  pret: (item, value) => (item.prets?.some(({ rendu }) => !rendu) ?? false) === (value === 'oui'),
  // Étiquette et emplacement comparés sans casse ni accents ; « (aucun) » : volumes sans emplacement.
  etiquette: (item, value) => (item.etiquettes ?? []).some((tag) => normalize(tag) === normalize(value)),
  emplacement: (item, value) => (value === NO_PLACE ? !item.manuel?.emplacement?.trim()
    : normalize(item.manuel?.emplacement ?? '').trim() === normalize(value).trim()),
  // Genre (S22) et éditeur ou label : comparés sans casse ni accents ; NO_GENRE : volumes sans genre.
  genre: (item, value) => (value === NO_GENRE ? !item.meta.genre?.trim() : normalize(item.meta.genre ?? '').trim() === normalize(value).trim()),
  editeur: (item, value) => normalize(item.meta.editeur ?? '').trim() === normalize(value).trim(),
  // Édition (2026-12-21) : « 6e édition », « Anarchy »… ; comparée sans casse ni accents.
  edition: (item, value) => normalize(item.meta.edition ?? '').trim() === normalize(value).trim(),
  // Écoute d'un disque (S26) : préférés, ou écoutés depuis 30 jours.
  ecoute: (item, value) => (value === 'prefere' ? item.ecoute?.prefere === true : listenedRecently(item, new Date().toISOString().slice(0, 10))),
  // Note : « au moins n étoiles », ou « sans » note.
  note: (item, value) => (value === 'sans' ? !item.avis?.note : (item.avis?.note ?? 0) >= Number(value)),
};

export const NO_PLACE = '(aucun)';
export const NO_GENRE = '(sans genre)';

/** Valeurs distinctes (casse et accents ignorés), triées : étiquettes ou emplacements utilisés. */
export function distinctValues(values) {
  const names = new Map();
  for (const value of values) {
    const clean = String(value ?? '').replace(/\s+/g, ' ').trim();
    if (clean && !names.has(normalize(clean))) names.set(normalize(clean), clean);
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}
export const knownTags = (items) => distinctValues(items.flatMap(({ etiquettes }) => etiquettes ?? []));
export const knownPlaces = (items) => distinctValues(items.map(({ manuel }) => manuel?.emplacement));
export const knownGenres = (items) => distinctValues(items.map(({ meta }) => meta?.genre));
export const knownPublishers = (items) => distinctValues(items.map(({ meta }) => meta?.editeur));
export const knownEditions = (items) => distinctValues(items.map(({ meta }) => meta?.edition));

// --- Mots cherchés (S44, revue UX n° 6) ---

const SHORT_NUMBER = /^(?:t(?:ome)?\.?)?0*(\d{1,3})$/; // « 3 », « 03 », « t3 »
const CODE_PART = /^\d{6,13}x?$/; // assez long pour être un bout d'ISBN ou d'EAN

/**
 * Texte cherché, découpé : « Spider-Man » donne deux mots, « 978-2-07-061275-8 » un seul, « tome 3 » devient « t3 ».
 */
export function queryWords(query) {
  return normalize(query)
    .replace(/\b(?:tome|t)\.?\s+(?=\d{1,3}\b)/g, 't')
    .split(/\s+/)
    .flatMap((word) => (/^\d[\d-]{8,}x?$/.test(word) ? [word.replace(/-/g, '')] : word.split(/[-–—]/)))
    .filter(Boolean);
}

/** Le nombre figure-t-il en entier dans le texte normalisé ? « 3 » : oui dans « 3e édition », non dans « 1933 ». */
export const hasNumber = (text, number) => new RegExp(`(?<!\\d)0*${number}(?!\\d)`).test(text);

/**
 * Un mot → (item, texte) → trouvé ? Un petit nombre est un numéro de tome, ou un nombre entier du texte : cherché dans
 * l'ISBN, il s'y trouvait presque toujours (« cartographe 9 » donnait toute la série). Les codes ne sont comparés
 * qu'à une suite d'au moins six chiffres.
 */
function wordMatcher(word) {
  const number = word.match(SHORT_NUMBER)?.[1];
  if (number != null) return ({ meta }, text) => tomeNumber(meta.tome) === Number(number) || hasNumber(text, Number(number));
  if (CODE_PART.test(word)) return ({ ids }, text) => text.includes(word) || [ids?.isbn, ids?.ean].some((code) => code && cleanCode(code).toLowerCase().includes(word));
  return (item, text) => text.includes(word);
}

/** Fautes entre deux mots (ajout, oubli, remplacement, inversion de deux lettres voisines) ; Infinity au-delà de max. */
export function typoDistance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return Infinity;
  let before = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = previous;
    previous = row;
  }
  return previous[b.length] <= max ? previous[b.length] : Infinity;
}

/**
 * Recherche sans résultat : la même, avec les mots inconnus de la collection remplacés par le plus proche
 * (« cartografe 2 » → « Cartographe 2 »), ou null. Une faute admise dès quatre lettres, deux dès huit. Rien n'est
 * remplacé d'office : l'interface propose. Les numéros sont ignorés pour juger du résultat (le tome peut manquer).
 */
export function suggestQuery(items, query) {
  const words = queryWords(query);
  const isText = (word) => !/\d/.test(word);
  const texts = items.map(searchableText);
  const unknown = words.filter((word) => word.length >= 4 && isText(word) && !texts.some((text) => text.includes(word)));
  if (!unknown.length) return null;
  const vocabulary = new Map(); // mot normalisé → mot tel qu'écrit
  for (const { meta, univers } of items) {
    for (const source of [meta.titre, meta.serie, meta.gamme, univers?.valeur, ...(meta.auteurs ?? [])]) {
      for (const written of String(source ?? '').split(/[^\p{L}\p{M}]+/u)) {
        if (written.length >= 3 && !vocabulary.has(normalize(written))) vocabulary.set(normalize(written), written);
      }
    }
  }
  const nearest = new Map();
  for (const word of unknown) {
    const max = word.length >= 8 ? 2 : 1;
    let best = null;
    for (const [known, written] of vocabulary) {
      const distance = typoDistance(word, known, max);
      if (distance < (best?.distance ?? Infinity)) best = { distance, written };
    }
    if (!best) return null;
    nearest.set(word, best.written);
  }
  const corrected = words.map((word) => nearest.get(word) ?? word);
  const textOnly = corrected.filter(isText).join(' ');
  return filterItems(items, { query: textOnly }).length ? corrected.join(' ') : null;
}

/** criteria : { query, type, possession, support, statut, jdr, pret ('oui' | 'non') } ; une valeur vide n'a pas d'effet. */
export function filterItems(items, { query = '', ...filters }) {
  const words = queryWords(query).map(wordMatcher);
  const active = Object.entries(filters).filter(([, value]) => value);
  return items.filter((item) => {
    if (!active.every(([name, value]) => matchers[name](item, value))) return false;
    if (!words.length) return true;
    const text = searchableText(item);
    return words.every((matches) => matches(item, text));
  });
}

/** Forme canonique d'un code : ISBN-13, ou EAN-13 (un UPC-A reçoit le zéro initial). */
export function canonicalCode(value) {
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

// --- Étiquettes épinglées (S26) ---

const MAX_PINNED = 6;
/** Étiquettes épinglées : textes non vides, sans doublon (casse ignorée), six au plus. */
export function pinnedTags(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.filter((tag) => typeof tag === 'string' && tag.trim())
    .map((tag) => tag.trim())
    .filter((tag) => !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()))
    .slice(0, MAX_PINNED);
}
