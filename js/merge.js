// Fusion des candidats renvoyés par les sources, avec la provenance de chaque champ (BRIEF.md § 4).

import { validateItem } from './schema.js';
import { normalize } from './search.js';

/** Ordre de confiance des sources par type ; une source absente de la liste passe après. */
export const SOURCE_PRIORITY = {
  livre: ['bnf', 'openlibrary', 'googlebooks'],
  bd: ['bnf', 'openlibrary', 'googlebooks'],
  jdr: ['bnf', 'openlibrary', 'googlebooks'],
  comics: ['openlibrary', 'bnf', 'googlebooks'],
  cd: ['discogs', 'musicbrainz'],
  vinyle: ['discogs', 'musicbrainz'],
};

const META_FIELDS = [
  'titre', 'sousTitre', 'auteurs', 'editeur', 'collection', 'serie', 'tome', 'gamme', 'edition',
  'annee', 'pages', 'langue', 'couvertureUrl', 'prixInitial',
];

/** Regroupe des candidats par source, dans l'ordre reçu. */
export function groupBySource(candidates) {
  const groups = {};
  for (const candidate of candidates) (groups[candidate.source] ??= []).push(candidate);
  return groups;
}

const significantWords = (title) => new Set(normalize(title ?? '').split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2));

/**
 * Écarte les candidats dont le titre ne partage aucun mot avec celui de la source prioritaire :
 * une base peut attribuer un ISBN au mauvais livre (Google Books : « Superman Kal » pour Watchmen).
 * Retourne { picks, rejected: [source…] }.
 */
export function consistentPicks(picks, type) {
  const order = [...new Set([...(SOURCE_PRIORITY[type] ?? []), ...Object.keys(picks)])].filter((source) => picks[source]);
  const reference = significantWords(picks[order[0]]?.fields.meta?.titre);
  if (!reference.size) return { picks, rejected: [] };
  const rejected = order.slice(1).filter((source) => {
    const words = significantWords(picks[source].fields.meta?.titre);
    return words.size > 0 && ![...words].some((word) => reference.has(word));
  });
  return { picks: Object.fromEntries(Object.entries(picks).filter(([source]) => !rejected.includes(source))), rejected };
}

/**
 * picks : { [source]: candidat retenu }. Chaque champ vient de la première source, dans l'ordre
 * de priorité du type, qui le fournit. Retourne { meta, ids, sources }.
 */
export function mergeCandidates(picks, type, date) {
  const order = [...new Set([...(SOURCE_PRIORITY[type] ?? []), ...Object.keys(picks)])].filter((source) => picks[source]);
  const meta = {};
  const ids = {};
  const given = new Map(order.map((source) => [source, []]));

  for (const field of META_FIELDS) {
    const source = order.find((name) => picks[name].fields.meta?.[field] !== undefined);
    if (!source) continue;
    meta[field] = picks[source].fields.meta[field];
    given.get(source).push(field);
  }
  for (const source of order) {
    for (const [key, value] of Object.entries(picks[source].fields.ids ?? {})) {
      if (key in ids) continue;
      ids[key] = value;
      given.get(source).push(key);
    }
  }
  const sources = order
    .filter((source) => given.get(source).length)
    .map((nom) => ({ nom, date, champs: given.get(nom) }));
  return { meta, ids, sources };
}

/** Item prêt pour store.addItem (sans id) ; lève une erreur si le modèle n'est pas respecté. */
export function buildItem({ meta, ids, sources }, { type, possession }) {
  const music = type === 'cd' || type === 'vinyle';
  const item = { type, possession, supports: music ? [type] : ['papier'], ids, meta, sources };
  if (!music) item.lecture = { statut: null }; // statuts de lecture masqués pour la musique (BRIEF.md § 3)
  const errors = validateItem({ ...item, id: 'nouveau' });
  if (errors.length) throw new Error(`Fiche incomplète : ${errors.join(', ')}.`);
  return item;
}
