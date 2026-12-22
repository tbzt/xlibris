// Complétion des fiches (S18) : relancer les sources par ISBN ou EAN pour remplir les champs vides d'un volume
// (import d'un tableur, saisie à la main). Fonctions pures. Un champ déjà rempli n'est jamais remplacé ;
// chaque champ ajouté porte sa provenance ; l'utilisateur valide avant tout enregistrement.

import { isMusicType } from './catalog.js';
import { consistentPicks, mergeCandidates } from './merge.js';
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

// S27 : catégories de musique (catalog.js).
const isEmpty = (value) => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);

/** Code à relancer : ISBN, sinon EAN ; null sans code. */
export const codeOf = ({ ids }) => ids?.isbn || ids?.ean || null;

/** Champs vides d'un volume, parmi ceux qu'une source peut fournir. Une photo de couverture tient lieu de couverture. */
export function missingFields(item) {
  const fields = isMusicType(item.type) ? MUSIC_FIELDS : [...BOOK_FIELDS, ...(item.type === 'jdr' ? ['gamme'] : [])]; // S50 : gamme lue à la BnF
  return fields.filter((field) => isEmpty(item.meta?.[field]) && !(field === 'couvertureUrl' && item.manuel?.photoCouverture));
}

/**
 * Volumes à compléter : avec un code et au moins un champ essentiel vide (auteur, éditeur, année ou couverture),
 * les moins complets d'abord. Les champs secondaires (série, collection…) ne suffisent pas à signaler un volume.
 * Options (S22) : autres champs essentiels, types retenus (GENRE_SEARCH).
 */
export function toComplete(items, { essential = ESSENTIAL, types = null } = {}) {
  return items
    .filter((item) => (!types || types.includes(item.type)) && codeOf(item) && missingFields(item).some((field) => essential.includes(field)))
    .map((item) => ({ item, missing: missingFields(item) }))
    .sort((a, b) => b.missing.length - a.missing.length || a.item.meta.titre.localeCompare(b.item.meta.titre, 'fr'));
}

const words = (title) => new Set(normalize(title ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));

/**
 * Complément proposé pour un volume, d'après les candidats des sources ({ [source]: [candidat…] }, le premier retenu).
 * Retourne { status: 'found', fields, sources } | { status: 'none' } | { status: 'mismatch', titre }. only : champs retenus (S22).
 * mismatch : le titre trouvé ne partage aucun mot avec celui de la fiche (code mal saisi, base erronée) : rien n'est proposé.
 */
export function completionFor(item, groups, date, { only = null } = {}) {
  const firstPicks = Object.fromEntries(Object.entries(groups).filter(([, list]) => list?.length).map(([source, list]) => [source, list[0]]));
  if (!Object.keys(firstPicks).length) return { status: 'none' };
  const { picks } = consistentPicks(firstPicks, item.type);
  const merged = mergeCandidates(picks, item.type, date);
  const mine = words(item.meta.titre);
  const theirs = words(merged.meta.titre);
  if (mine.size && theirs.size && ![...theirs].some((word) => mine.has(word))) return { status: 'mismatch', titre: merged.meta.titre };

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
