// Recherche plein texte et filtres de la collection.

import { cleanCode, parseCode } from './isbn.js';
import { SUPPORT_LABELS, categoryOf, rayonOf } from './catalog.js';
import { listenedRecently } from './reading.js';

/** Minuscules, sans accents ni apostrophes : base de toute comparaison de textes. */
export const normalize = (text) => text
  .normalize('NFD')
  .replace(/\p{M}/gu, '')
  .replace(/[’']/g, ' ')
  .toLowerCase();

function searchableText(item) {
  const { meta, univers, ids, etiquettes, manuel, supports } = item;
  return normalize([
    meta.titre, meta.sousTitre, meta.serie, meta.gamme, meta.edition, meta.collection, meta.editeur, meta.genre, ...(meta.styles ?? []),
    ...(meta.auteurs ?? []), univers?.valeur, ids?.isbn, ids?.ean, ...(etiquettes ?? []), manuel?.emplacement, item.emprunt?.lieu,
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
  // Emprunts à la médiathèque (S29) : chez moi (pas encore rendus) ou rendus.
  emprunt: (item, value) => item.possession === 'emprunte' && Boolean(item.emprunt) && (value === 'rendu') === Boolean(item.emprunt.rendu),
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
