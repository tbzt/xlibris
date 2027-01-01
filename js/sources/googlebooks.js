// Google Books (API v1, clé de l'utilisateur). Échantillons : docs/samples/googlebooks-*.json.
// Une recherche isbn:… renvoie parfois une autre édition (sans l'ISBN demandé) : elle est écartée.
// Les vignettes s'affichent mais n'autorisent pas la lecture de leurs pixels (pas d'en-tête CORS).

import { parseCode } from '../isbn.js';
import { bestSummary } from '../blurb.js';
import { candidate, fetchFrom, yearFrom } from './common.js';

export const name = 'googlebooks';
export const handles = ['livre', 'bd', 'comics', 'jdr'];
export const requiresKey = 'googlebooks';

const API = 'https://www.googleapis.com/books/v1/volumes';
const SEARCH_LIMIT = 10;

/** Vignette en https, sans l'effet « page cornée ». */
const coverFrom = (links) => links?.thumbnail?.replace(/^http:/, 'https:').replace('&edge=curl', '');

const identifiersOf = (info) => (info.industryIdentifiers ?? []).map(({ identifier }) => identifier);

export function volumeToFields({ id, volumeInfo: info }) {
  const isbn13 = info.industryIdentifiers?.find(({ type }) => type === 'ISBN_13')?.identifier;
  return {
    meta: {
      titre: info.title,
      sousTitre: info.subtitle,
      auteurs: info.authors,
      editeur: info.publisher,
      annee: yearFrom(info.publishedDate),
      pages: info.pageCount > 0 ? info.pageCount : null, // 0 = inconnu
      langue: info.language,
      couvertureUrl: coverFrom(info.imageLinks),
    },
    ids: { isbn: isbn13, googleId: id },
    notes: bestSummary([info.description], { langue: info.language }), // S189 ; parfois les dimensions du paquet, écartées
  };
}

/** Garde les volumes qui portent l'ISBN (10 ou 13) demandé. */
export function matchingVolumes(response, code) {
  const wanted = [code.isbn13, code.isbn10].filter(Boolean);
  return (response.items ?? []).filter(({ volumeInfo }) => identifiersOf(volumeInfo).some((id) => wanted.includes(id)));
}

const url = (query, key, limit) => `${API}?q=${encodeURIComponent(query)}&maxResults=${limit}&key=${encodeURIComponent(key)}`;

export async function lookupByCode(code, keys = {}) {
  const parsed = parseCode(code);
  if (parsed?.kind !== 'isbn' || !keys.googlebooks) return [];
  const response = await fetchFrom(name, url(`isbn:${parsed.isbn13}`, keys.googlebooks, 5));
  return matchingVolumes(response, parsed).map((volume) => candidate(name, 0.7, volumeToFields(volume)));
}

export async function search(text, keys = {}) {
  if (!keys.googlebooks) return [];
  const response = await fetchFrom(name, url(text.trim(), keys.googlebooks, SEARCH_LIMIT));
  return (response.items ?? []).map((volume, rank) => candidate(name, Math.max(0.1, 0.45 - rank * 0.04), volumeToFields(volume)));
}
