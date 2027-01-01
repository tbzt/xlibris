// Sudoc, catalogue des bibliothèques universitaires (Abes), notices UNIMARC (S51). Échantillons : docs/samples/sudoc-*.
// Sans clé, CORS ouvert pour les deux services utilisés : isbn2ppn (ISBN → numéros de notices) puis {ppn}.xml. La recherche
// par titre (SRU) répond sans en-tête CORS : non utilisée. Licence Ouverte, source et date à garder (provenance).
// Rôle : relayer la BnF quand elle ne connaît pas un livre ou ne répond pas.

import { formFromForms, genreFromForms, stylesFromForms } from '../genre.js';
import { parseCode } from '../isbn.js';
import { candidate, fetchFrom, languageFrom, yearFrom } from './common.js';
import { authors, categoryOfRecord, contributors, fieldsOf, first, heightCm, pages, price, rangeFromParent, seriesOf, summary, valueOf } from './unimarc.js';

export const name = 'sudoc';
export const handles = ['livre', 'bd', 'comics', 'manga', 'jdr'];
export const codes = ['isbn'];

const SERVICE = 'https://www.sudoc.fr';
const MAX_RECORDS = 3;

/** Réponse d'isbn2ppn → numéros de notices ; result est un objet pour une notice, une liste pour plusieurs. */
export const ppnsFrom = (response) => [response?.sudoc ?? []].flat().flatMap(({ query }) => query?.result ?? []).map(({ ppn }) => ppn).filter(Boolean);

const isbn13Of = (text) => parseCode(text ?? '')?.isbn13 ?? null;

/**
 * Notice → champs (série et tome : seriesOf, unimarc.js). Une même notice peut réunir plusieurs tirages : Pyramides (2000) porte aussi l'ISBN de la
 * réédition de 2011. Son année et sa pagination ne sont alors pas reprises ; le prix, lui, est noté par ISBN.
 */
export function recordToFields(record, isbn13) {
  if (!first(record, '200', 'a')) return null;
  const numbers = fieldsOf(record, '010');
  const printings = new Set(numbers.map((subs) => isbn13Of(valueOf(subs, 'a'))).filter(Boolean));
  const mine = numbers.find((subs) => isbn13Of(valueOf(subs, 'a')) === isbn13) ?? [];
  const shared = printings.size > 1;
  const type = categoryOfRecord(record);
  const rpg = type === 'jdr';
  const volume = seriesOf(record, { rpg });
  const range = rpg && !volume.serie ? rangeFromParent(first(record, '461', 't')) : { gamme: null, edition: null };
  const coded = first(record, '100', 'a');
  return {
    ...(type ? { type } : {}),
    meta: {
      titre: volume.titre,
      sousTitre: volume.sousTitre,
      serie: volume.serie,
      gamme: range.gamme,
      tome: volume.tome,
      // Zone 205 (« Nouvelle édition française ») : reprise pour un JdR seulement, où l'édition compte ; ailleurs, du bruit.
      edition: rpg ? first(record, '205', 'a') ?? range.edition : null,
      auteurs: authors(record),
      contributions: contributors(record, type, 'idref'), // S131
      editeur: first(record, '214', 'c') ?? first(record, '210', 'c'),
      collection: first(record, '225', 'a'),
      annee: shared ? null : yearFrom(coded?.slice(9, 13)) ?? yearFrom(first(record, '214', 'd') ?? first(record, '210', 'd')),
      pages: shared ? null : pages(first(record, '215', 'a')),
      hauteur: shared ? null : heightCm(first(record, '215', 'd')), // S132
      genre: genreFromForms(fieldsOf(record, '608').map((subs) => valueOf(subs, 'a'))), // S54
      forme: formFromForms(fieldsOf(record, '608').map((subs) => valueOf(subs, 'a'))), // S122
      styles: stylesFromForms(fieldsOf(record, '608').map((subs) => valueOf(subs, 'a'))), // S118
      langue: languageFrom(first(record, '101', 'a')),
      titreOriginal: first(record, '454', 't'),
      prixInitial: price(valueOf(mine, 'd'), name),
    },
    ids: { isbn: isbn13 },
    notes: summary(record), // S189
  };
}

export async function lookupByCode(code) {
  const parsed = parseCode(code);
  if (parsed?.kind !== 'isbn') return [];
  const idsOf = async (isbn) => {
    try {
      return ppnsFrom(await fetchFrom(name, `${SERVICE}/services/isbn2ppn/${isbn}&format=text/json`));
    } catch (error) {
      if (error.status === 404) return []; // ISBN inconnu : le service répond 404
      throw error;
    }
  };
  const ppns = (await idsOf(parsed.isbn13)).slice(0, MAX_RECORDS);
  const records = await Promise.all(ppns.map(async (ppn) => {
    const document = new DOMParser().parseFromString(await fetchFrom(name, `${SERVICE}/${ppn}.xml`, { as: 'text' }), 'application/xml');
    if (document.querySelector('parsererror')) throw new Error('sudoc : réponse XML illisible');
    const fields = recordToFields(document, parsed.isbn13);
    return fields && { ...fields, ids: { ...fields.ids, ppn } };
  }));
  return records.filter(Boolean).map((fields) => candidate(name, 0.85, fields));
}

const GENRE_RECORDS = 5;
/** Genres que disent les notices de ces ISBN (S123), un par notice ; cinq notices au plus. */
export async function genresOfIsbns(isbns) {
  let ppns;
  try {
    ppns = ppnsFrom(await fetchFrom(name, `${SERVICE}/services/isbn2ppn/${isbns.join(',')}&format=text/json`));
  } catch (error) {
    if (error.status === 404) return []; // aucun de ces ISBN n'est connu
    throw error;
  }
  const genres = await Promise.all([...new Set(ppns)].slice(0, GENRE_RECORDS).map(async (ppn) => {
    const document = new DOMParser().parseFromString(await fetchFrom(name, `${SERVICE}/${ppn}.xml`, { as: 'text' }), 'application/xml');
    return genreFromForms(fieldsOf(document, '608').map((subs) => valueOf(subs, 'a')));
  }));
  return genres.filter(Boolean);
}

/** Pas de recherche par titre depuis un navigateur (voir en tête). */
export const search = async () => [];
