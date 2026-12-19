// Open Library (Internet Archive). Échantillons : docs/samples/openlibrary-*.json.
// Appel direct depuis le navigateur (CORS ouvert), couvertures comprises.

import { parseCode } from '../isbn.js';
import { candidate, fetchFrom, yearFrom } from './common.js';

export const name = 'openlibrary';
export const handles = ['livre', 'bd', 'comics', 'jdr'];

const BASE = 'https://openlibrary.org';
const COVERS = 'https://covers.openlibrary.org/b';
const SEARCH_FIELDS = 'key,title,subtitle,author_name,first_publish_year,number_of_pages_median,cover_i,cover_edition_key';
const SEARCH_LIMIT = 10;

const olid = (key) => key?.split('/').pop() ?? null;

/** Une entrée de api/books (jscmd=data) → champs de l'édition. */
export function bookToFields(book, isbn13) {
  return {
    meta: {
      titre: book.title,
      sousTitre: book.subtitle,
      auteurs: book.authors?.map((author) => author.name),
      editeur: book.publishers?.[0]?.name,
      annee: yearFrom(book.publish_date),
      pages: book.number_of_pages,
      couvertureUrl: book.cover?.medium ?? book.cover?.large ?? null,
    },
    ids: { isbn: isbn13, olid: olid(book.key) },
  };
}

/**
 * Un résultat de search.json → champs. La recherche décrit l'œuvre, toutes éditions confondues :
 * éditeur, langue et ISBN n'y sont pas fiables et ne sont pas repris.
 */
export function workToFields(work) {
  return {
    meta: {
      titre: work.title,
      sousTitre: work.subtitle,
      auteurs: work.author_name,
      annee: work.first_publish_year,
      pages: work.number_of_pages_median,
      couvertureUrl: work.cover_i ? `${COVERS}/id/${work.cover_i}-M.jpg` : null,
    },
    ids: { olid: work.cover_edition_key },
  };
}

/** Couverture connue par ISBN, même quand la fiche de l'édition n'en déclare pas. */
async function coverByIsbn(isbn13) {
  const url = `${COVERS}/isbn/${isbn13}-M.jpg`;
  const response = await fetchFrom(name, `${url}?default=false`, { method: 'HEAD' }).catch(() => null);
  return response?.ok ? url : null;
}

export async function lookupByCode(code) {
  const parsed = parseCode(code);
  if (parsed?.kind !== 'isbn') return [];
  const keys = [parsed.isbn13, parsed.isbn10].filter(Boolean).map((form) => `ISBN:${form}`).join(',');
  const [books, cover] = await Promise.all([
    fetchFrom(name, `${BASE}/api/books?bibkeys=${keys}&jscmd=data&format=json`),
    coverByIsbn(parsed.isbn13),
  ]);
  // Les deux formes d'ISBN peuvent désigner la même fiche.
  const unique = [...new Map(Object.values(books).map((book) => [book.key, book])).values()];
  return unique.map((book) => {
    const fields = bookToFields(book, parsed.isbn13);
    fields.meta.couvertureUrl ??= cover;
    return candidate(name, 0.8, fields);
  });
}

export async function search(text) {
  const url = `${BASE}/search.json?q=${encodeURIComponent(text.trim())}&fields=${SEARCH_FIELDS}&limit=${SEARCH_LIMIT}`;
  const { docs } = await fetchFrom(name, url);
  return docs.map((work, rank) => candidate(name, Math.max(0.1, 0.5 - rank * 0.04), workToFields(work)));
}
