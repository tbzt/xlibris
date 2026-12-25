// Complétion des fiches (S18) : relancer les sources par ISBN ou EAN pour remplir les champs vides d'un volume
// (import d'un tableur, saisie à la main). Fonctions pures. Un champ déjà rempli n'est jamais remplacé ;
// chaque champ ajouté porte sa provenance ; l'utilisateur valide avant tout enregistrement.

import { isMusicType } from './catalog.js';
import { cleanStyles } from './genre.js';
import { parseCode } from './isbn.js';
import { printed } from './media.js';
import { consistentPicks, defaultPicks, mergeCandidates } from './merge.js';
import { normalize } from './search.js';

const BOOK_FIELDS = ['auteurs', 'editeur', 'annee', 'pages', 'couvertureUrl', 'collection', 'serie', 'tome', 'langue', 'genre'];
const MUSIC_FIELDS = ['auteurs', 'editeur', 'annee', 'couvertureUrl', 'genre', 'styles'];
const ESSENTIAL = ['auteurs', 'editeur', 'annee', 'couvertureUrl'];

export const FIELD_LABELS = {
  auteurs: 'auteur(s)', editeur: 'éditeur', annee: 'année', pages: 'pages', couvertureUrl: 'couverture',
  collection: 'collection', serie: 'série', gamme: 'gamme', tome: 'tome', langue: 'langue', genre: 'genre', styles: 'styles',
};

/** Genres à trouver (S22) : livres (BnF, zone 105) et disques (Discogs) ; les autres types n'ont pas de source de genre. */
export const GENRE_SEARCH = { essential: ['genre'], types: ['livre', 'album', 'single', 'compilation', 'bo'], only: ['genre', 'styles'] };

/**
 * Séries et tomes à trouver (S54) : bandes dessinées, mangas et comics sans série ou sans tome, jeux de rôle sans gamme.
 * Un roman seul n'a pas de série à chercher.
 */
export const SERIES_SEARCH = {
  types: ['bd', 'manga', 'comics', 'jdr'], essentialOf: ({ type }) => (type === 'jdr' ? ['gamme'] : ['serie', 'tome']), only: ['serie', 'tome', 'gamme'],
};

const SEARCH_AGAIN_DAYS = 180;
/** Cherché en vain il y a moins de six mois (S54) : pas reproposé à chaque visite. */
const searchedRecently = ({ recherches }, mode, today) => Boolean(mode && today && recherches?.[mode]
  && (Date.parse(today) - Date.parse(recherches[mode])) / 86400000 < SEARCH_AGAIN_DAYS);
/** Note une recherche faite (S54 : sans résultat ; S113 : quel que soit son résultat, sous « tout »). */
export const markSearched = (item, mode, date) => ({ ...item, recherches: { ...item.recherches, [mode]: date } });

// S27 : catégories de musique (catalog.js).
const isEmpty = (value) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);

/** Code à relancer : ISBN, sinon EAN ; null sans code. */
export const codeOf = ({ ids }) => ids?.isbn || ids?.ean || null;

/** Champs vides d'un volume, parmi ceux qu'une source peut fournir. Une photo de couverture tient lieu de couverture. */
export function missingFields(item) {
  const fields = isMusicType(item.type) ? MUSIC_FIELDS : [...BOOK_FIELDS, ...(printed(item.type) ? ['styles'] : []), ...(item.type === 'jdr' ? ['gamme'] : [])]; // S50 : gamme lue à la BnF
  return fields.filter((field) => isEmpty(item.meta?.[field]) && !(field === 'couvertureUrl' && item.manuel?.photoCouverture));
}

/**
 * Volumes à compléter : avec un code et au moins un champ essentiel vide (auteur, éditeur, année ou couverture),
 * les moins complets d'abord. Les champs secondaires (série, collection…) ne suffisent pas à signaler un volume.
 * Options (S22) : autres champs essentiels, types retenus (GENRE_SEARCH).
 */
export function toComplete(items, { essential = ESSENTIAL, essentialOf = () => essential, types = null, mode = null, today = null } = {}) {
  return items
    .filter((item) => (!types || types.includes(item.type)) && codeOf(item) && !searchedRecently(item, mode, today) && missingFields(item).some((field) => essentialOf(item).includes(field)))
    .map((item) => ({ item, missing: missingFields(item) }))
    .sort((a, b) => b.missing.length - a.missing.length || a.item.meta.titre.localeCompare(b.item.meta.titre, 'fr'));
}

// --- Une seule recherche par volume (S113) : tout ce qui lui manque, en une fois ---

const FAILED_AGAIN_DAYS = 7;
/** Champs dont l'absence justifie une recherche : essentiels, genre (livres, disques), série et tome ou gamme (bandes dessinées, JdR). */
function wantedFields(item, today) {
  const wanted = (mode, { essential, essentialOf = () => essential, types = null }) => (
    (types && !types.includes(item.type)) || searchedRecently(item, mode, today) ? [] : essentialOf(item));
  return new Set([...wanted('champs', { essential: ESSENTIAL }), ...wanted('genre', GENRE_SEARCH), ...wanted('serie', SERIES_SEARCH)]);
}

/**
 * Volumes à chercher, les moins complets d'abord. N'y sont pas : ceux qui ont déjà une réponse à valider, ceux cherchés il y a moins
 * de six mois (même complétés en partie ; sept jours si une source était en panne), ceux laissés incomplets exprès, ceux dont le code
 * est illisible ou désigne peut-être un autre ouvrage.
 */
export function toSearch(items, today) {
  const recent = ({ recherches }) => recherches?.panne && (Date.parse(today) - Date.parse(recherches.panne)) / 86400000 < FAILED_AGAIN_DAYS;
  return items.filter((item) => parseCode(codeOf(item)) && !item.trouve && !item.verifie?.incomplet && !(item.soupcon && !item.verifie?.autre) && !searchedRecently(item, 'tout', today) && !recent(item))
    .map((item) => ({ item, missing: missingFields(item), wanted: wantedFields(item, today) }))
    .filter(({ missing, wanted }) => missing.some((field) => wanted.has(field)))
    .sort((a, b) => b.missing.length - a.missing.length || a.item.meta.titre.localeCompare(b.item.meta.titre, 'fr'))
    .map(({ item }) => item);
}

/** La réponse des sources, gardée sur la fiche jusqu'à ce qu'on la valide : trouve { date, champs, sources }. */
export const withFinding = (item, { fields, sources }, date) => ({ ...item, trouve: { date, champs: fields, sources } });
export function withoutFinding(item) {
  if (!item.trouve) return item;
  const { trouve, ...rest } = item;
  return rest;
}

/** Réponse encore utile : champs toujours vides et non refusés. { fields, sources } (forme de completionFor), ou null. */
export function findingOf(item, refused = () => false) {
  if (!item.trouve) return null;
  const missing = missingFields(item);
  const fields = Object.fromEntries(Object.entries(item.trouve.champs ?? {}).filter(([field, value]) => missing.includes(field) && !refused(field, value)));
  return Object.keys(fields).length ? { fields, sources: item.trouve.sources ?? [] } : null;
}

const words = (title) => new Set(normalize(title ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));

/**
 * Complément proposé pour un volume, d'après les candidats des sources ({ [source]: [candidat…] }, le premier retenu).
 * Retourne { status: 'found', fields, sources } | { status: 'none' } | { status: 'mismatch', titre }. only : champs retenus (S22).
 * mismatch : le titre trouvé ne partage aucun mot avec celui de la fiche (code mal saisi, base erronée) : rien n'est proposé.
 */
export function completionFor(item, groups, date, { only = null } = {}) {
  const firstPicks = defaultPicks(groups);
  if (!Object.keys(firstPicks).length) return { status: 'none' };
  const { picks } = consistentPicks(firstPicks, item.type);
  const merged = mergeCandidates(picks, item.type, date);
  // S54 : la série compte ; « One Piece » en fiche et « Opération régicide » (One Piece, 86) à la BnF sont le même livre.
  const named = ({ titre, serie, gamme }) => words([titre, serie, gamme].filter(Boolean).join(' '));
  const mine = named(item.meta);
  const theirs = named(merged.meta);
  if (mine.size && theirs.size && ![...theirs].some((word) => mine.has(word))) return { status: 'mismatch', titre: merged.meta.titre };

  // S118 : la fiche garde son genre ; celui des sources, s'il en diffère, devient un style.
  if (printed(item.type) && item.meta.genre) {
    const giver = merged.sources.find(({ champs }) => champs.includes('genre'));
    const styles = cleanStyles([merged.meta.genre, ...(merged.meta.styles ?? [])], item.meta.genre);
    if (styles && giver && !giver.champs.includes('styles') && cleanStyles([merged.meta.genre], item.meta.genre)) giver.champs.push('styles');
    merged.meta.styles = styles;
  }
  const fields = {};
  for (const field of missingFields(item)) if ((!only || only.includes(field)) && !isEmpty(merged.meta[field])) fields[field] = merged.meta[field];
  if (!Object.keys(fields).length) return { status: 'none' };
  // Provenance : chaque champ ajouté, rattaché à la source qui l'a fourni.
  const sources = merged.sources
    .map(({ nom, champs }) => ({ nom, date, champs: champs.filter((field) => field in fields) }))
    .filter(({ champs }) => champs.length);
  return { status: 'found', fields, sources };
}

/** Applique les champs choisis (sous-ensemble de completion.fields) ; la provenance est complétée par source. */
export function applyCompletion(item, completion, chosen = Object.keys(completion.fields)) {
  const fields = Object.fromEntries(Object.entries(completion.fields).filter(([field]) => chosen.includes(field)));
  if (!Object.keys(fields).length) return item;
  const sources = [...(item.sources ?? [])];
  for (const { nom, date, champs } of completion.sources) {
    const added = champs.filter((field) => field in fields);
    if (!added.length) continue;
    const index = sources.findIndex((entry) => entry.nom === nom);
    if (index >= 0) sources[index] = { ...sources[index], date, champs: [...new Set([...(sources[index].champs ?? []), ...added])] };
    else sources.push({ nom, date, champs: added });
  }
  return { ...item, meta: { ...item.meta, ...fields }, sources };
}

/** « éditeur : Dargaud ; 48 pages ; couverture » : résumé lisible d'un complément. */
export function describeFields(fields) {
  return Object.entries(fields).map(([field, value]) => {
    if (field === 'couvertureUrl') return 'couverture';
    if (field === 'pages') return `${value} pages`;
    return `${FIELD_LABELS[field]} : ${Array.isArray(value) ? value.join(', ') : value}`;
  }).join(' ; ');
}
