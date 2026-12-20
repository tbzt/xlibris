// Catalogue général de la BnF, interface SRU, notices UNIMARC.
// Échantillons : docs/samples/bnf-*.xml. Appel direct depuis le navigateur (CORS ouvert).
// S31 : aussi les vidéos (DVD, Blu-ray), par code-barres EAN (zone 073) ou par titre (bnf-film-*.xml, bnf-serie-titre.xml).

import { parseCode } from '../isbn.js';
import { normalize } from '../search.js';
import { genreFromBnf } from '../genre.js';
import { candidate, fetchFrom, languageFrom, yearFrom } from './common.js';

export const name = 'bnf';
export const handles = ['livre', 'bd', 'comics', 'jdr', 'film', 'serie'];
/** Codes lus : ISBN (livres) et EAN / UPC (vidéos ; les disques restent à Discogs et MusicBrainz). */
export const codes = ['isbn', 'ean', 'upc'];

const ENDPOINT = 'https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&recordSchema=unimarcXchange';
const MARC = 'info:lc/xmlns/marcxchange-v2';
const SEARCH_LIMIT = 10;
const SEARCH_POOL = 30;
const VIDEO_SHARE = 5; // vidéos gardées dans une recherche mêlée (S31) // la BnF ne classe pas par pertinence : on trie localement un lot plus large
// Rôles UNIMARC retenus comme auteurs : auteur (070), illustrateur (440), scénariste (690), rôle absent.
// Les traducteurs (730), préfaciers, directeurs de publication (zone 702) sont écartés.
const AUTHOR_ROLES = ['070', '440', '690', null];

/** Retire les caractères de non-tri (« \x88Une \x89aventure ») et les espaces superflus. */
const clean = (text) => text?.replace(/[\u0088\u0089\u0098\u009C]/g, '').replace(/\s+/g, ' ').trim() || null;

/** Zones d'une étiquette : chacune est la liste de ses sous-zones { code, text }. */
const fieldsOf = (record, tag) => [...record.getElementsByTagNameNS(MARC, 'datafield')]
  .filter((field) => field.getAttribute('tag') === tag)
  .map((field) => [...field.getElementsByTagNameNS(MARC, 'subfield')]
    .map((sub) => ({ code: sub.getAttribute('code'), text: clean(sub.textContent) })));
/** Zone codée lue telle quelle : les positions comptent, les blancs aussi (105 $a). */
const rawCoded = (record, tag) => {
  const field = [...record.getElementsByTagNameNS(MARC, 'datafield')].find((node) => node.getAttribute('tag') === tag);
  const sub = field && [...field.getElementsByTagNameNS(MARC, 'subfield')].find((node) => node.getAttribute('code') === 'a');
  return sub?.textContent ?? null;
};
const valueOf = (subfields, code) => subfields.find((sub) => sub.code === code)?.text ?? null;
const first = (record, tag, code) => fieldsOf(record, tag).map((subs) => valueOf(subs, code)).find(Boolean) ?? null;

const names = (record, tags, roles) => tags.flatMap((tag) => fieldsOf(record, tag))
  .filter((subs) => roles.includes(valueOf(subs, '4')))
  .map((subs) => [valueOf(subs, 'b'), valueOf(subs, 'a')].filter(Boolean).join(' '))
  .filter(Boolean);
// Les recueils (coffrets de JdR) n'ont souvent ni 700 ni 701 : les auteurs sont en 702, rôle explicite exigé
// (docs/samples/bnf-recueil.xml : 070 auteurs, 651 directeur de publication écarté).
const authors = (record) => {
  const main = names(record, ['700', '701'], AUTHOR_ROLES);
  return main.length ? main : names(record, ['702'], AUTHOR_ROLES.filter(Boolean));
};

// Vidéos (S31). Rôles UNIMARC : réalisateur (300) ; acteurs (005) et compositeur (230) écartés.
const DIRECTOR_ROLES = ['300'];

/** Notice d'image animée : position 6 de l'en-tête « g » (docs/samples/bnf-film-ean.xml : « cgm »). */
export const isVideoRecord = (record) => record.getElementsByTagNameNS(MARC, 'leader')[0]?.textContent?.[6] === 'g';

/** « 1 DVD vidéo monoface zone 2 », « 1 BD vidéo » (Blu-ray) → support ; null si la zone 215 ne le dit pas. */
export function videoSupport(text) {
  if (/\bBD vidéo|blu-?ray/i.test(text ?? '')) return 'bluray';
  if (/\bDVD\b/i.test(text ?? '')) return 'dvd';
  return null;
}

/** Série : notes 300 « Série en version originale… » ou « série télévisée » (docs/samples/bnf-serie-titre.xml). */
const isSeries = (record) => fieldsOf(record, '300').some((subs) => /^série\b|série télévisée/i.test(valueOf(subs, 'a') ?? ''));

/** « TF1 vidéo [éd., distrib.] » → « TF1 vidéo ». */
const withoutRole = (text) => text?.replace(/\s*\[[^\]]*\]\s*$/, '').trim() || null;

/**
 * Notice vidéo → champs : catégorie et support (« film:dvd », « serie:bluray »), titre (200 $a), partie (200 $h, « Livre V »)
 * en sous-titre, mention d'édition (200 $e, « édition collector »), réalisateurs, éditeur, année, EAN.
 */
export function videoToFields(record) {
  const title = first(record, '200', 'a');
  if (!title || title.startsWith('[')) return null;
  const series = isSeries(record);
  const support = videoSupport(first(record, '215', 'a'));
  const coded = first(record, '100', 'a');
  return {
    type: `${series ? 'serie' : 'film'}${support ? `:${support}` : ''}`,
    meta: {
      titre: title,
      sousTitre: first(record, '200', 'h'),
      edition: first(record, '200', 'e'),
      serie: series ? title : null,
      auteurs: names(record, ['700', '701', '702'], DIRECTOR_ROLES).filter((person, index, all) => all.indexOf(person) === index),
      editeur: withoutRole(first(record, '214', 'c') ?? first(record, '210', 'c')),
      annee: yearFrom(coded?.slice(9, 13)) ?? yearFrom(first(record, '214', 'd') ?? first(record, '210', 'd')),
      langue: languageFrom(first(record, '101', 'a')),
    },
    ids: {
      ean: first(record, '073', 'a'),
      bnfArk: record.getAttribute('id'),
    },
  };
}

/** « [Recueil. Emysfer] », « [Recueil. Ptolus » → « Emysfer », « Ptolus » ; null pour un autre titre entre crochets. */
export const recueilName = (title) => title?.match(/^\[Recueil\.\s*([^\]]+?)\s*\]?$/)?.[1] ?? null;
const unbracket = (text) => text?.replace(/^\[|\]$/g, '').trim() || null;

/** « 25 EUR », « 19,50 F » → { montant, devise }. */
function price(text) {
  const match = text?.match(/(\d+(?:[.,]\d+)?)\s*(EUR\b|€|FRF\b|F\b)/i);
  if (!match) return null;
  return { montant: Number(match[1].replace(',', '.')), devise: /^F/i.test(match[2]) ? 'FRF' : 'EUR', source: name };
}

/** « 1 vol. (332 p.) », « 1 volume/48 pages » → nombre de pages. */
const pages = (text) => Number(text?.match(/(\d+)\s*(?:p\.|pages)/)?.[1]) || null;

/**
 * Une notice UNIMARC → champs meta / ids. Les notices « [Recueil. …] » (ensembles : coffrets de JdR, intégrales)
 * ne sont gardées que si elles portent un ISBN : c'est alors le produit acheté (docs/samples/bnf-recueil.xml).
 * Leur nom devient titre et gamme ; la mention d'édition (010 $b, « éd. complète (boîte) ») est reprise.
 */
export function recordToFields(record) {
  if (isVideoRecord(record)) return videoToFields(record);
  let title = first(record, '200', 'a');
  const isbn = parseCode(first(record, '010', 'a') ?? '');
  const recueil = recueilName(title);
  if (title?.startsWith('[') && !(recueil && isbn)) return null;
  if (!title) return null;
  if (recueil) title = recueil;
  // Série : lien 461 numéroté ; une mention 225 seule est une collection d'éditeur (« Le Livre de poche ; 145 »).
  const series = fieldsOf(record, '461').find((subs) => valueOf(subs, 'v')) ?? [];
  const coded = first(record, '100', 'a');

  return {
    meta: {
      titre: title,
      sousTitre: recueil ? unbracket(first(record, '200', 'e')) : first(record, '200', 'e'),
      auteurs: authors(record),
      editeur: first(record, '214', 'c') ?? first(record, '210', 'c'),
      collection: first(record, '225', 'a'),
      serie: valueOf(series, 't'),
      gamme: recueil,
      edition: recueil ? first(record, '010', 'b') : null,
      tome: valueOf(series, 'v')?.replace(/^tome\s*/i, ''),
      annee: yearFrom(coded?.slice(9, 13)) ?? yearFrom(first(record, '214', 'd') ?? first(record, '210', 'd')),
      pages: pages(first(record, '215', 'a')),
      langue: languageFrom(first(record, '101', 'a')),
      prixInitial: price(first(record, '010', 'd')),
      // S22 : roman, essai, poésie… (cadre de classement 686, sinon zone 105 ; voir js/genre.js)
      genre: genreFromBnf({ classification: fieldsOf(record, '686').map((subs) => valueOf(subs, 'a')), coded: rawCoded(record, '105') }),
    },
    ids: {
      isbn: isbn?.isbn13 ?? null,
      bnfArk: record.getAttribute('id'),
    },
  };
}

/** Texte XML d'une réponse SRU → liste de champs. */
export function parseResponse(xml) {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.querySelector('parsererror')) throw new Error('bnf : réponse XML illisible');
  return [...document.getElementsByTagNameNS(MARC, 'record')].map(recordToFields).filter(Boolean);
}

const query = (cql, limit) => `${ENDPOINT}&maximumRecords=${limit}&query=${encodeURIComponent(cql)}`;
const quoted = (text) => `"${text.replace(/["\\]/g, ' ')}"`;

/** La BnF indexe l'ISBN tel qu'imprimé : un livre d'avant 2007 n'est connu que par son ISBN-10. */
export async function lookupByCode(code) {
  const parsed = parseCode(code);
  if (!parsed) return [];
  if (parsed.kind !== 'isbn') {
    // Vidéos (S31) : la zone 073 garde l'EAN imprimé ; un UPC (12 chiffres) est aussi essayé précédé de 0.
    const forms = [parsed.code, parsed.kind === 'upc' && `0${parsed.code}`].filter(Boolean).map((form) => `bib.ean all "${form}"`);
    const records = parseResponse(await fetchFrom(name, query(forms.join(' or '), SEARCH_LIMIT), { as: 'text' }));
    return records.filter(({ type }) => type).map((fields) => candidate(name, 0.9, { ...fields, ids: { ...fields.ids, ean: fields.ids.ean ?? parsed.code } }));
  }
  const forms = [parsed.isbn13, parsed.isbn10].filter(Boolean).map((form) => `bib.isbn adj "${form}"`);
  const records = parseResponse(await fetchFrom(name, query(forms.join(' or '), SEARCH_LIMIT), { as: 'text' }));
  return records.map((fields) => candidate(name, 0.9, { ...fields, ids: { ...fields.ids, isbn: parsed.isbn13 } }));
}

/** Part des mots de la requête présents dans le titre et les auteurs ; un titre exact compte double. */
export function relevance(fields, text) {
  const words = normalize(text).split(/\s+/).filter(Boolean);
  const { titre, sousTitre, auteurs = [] } = fields.meta;
  const haystack = normalize([titre, sousTitre, ...auteurs].filter(Boolean).join(' '));
  const found = words.filter((word) => haystack.includes(word)).length / words.length;
  return normalize(titre) === normalize(text) ? Math.min(1, found + 0.5) : found;
}

/**
 * options.doctypes (S31) : types de document BnF cherchés, « a » (textes imprimés, par défaut), « h » (vidéos),
 * « a h » (les deux) ; null : aucune recherche (un disque cherché par titre).
 */
export async function search(text, keys, { doctypes = 'a' } = {}) {
  if (!doctypes) return [];
  const words = quoted(text.trim());
  // Une requête par type, classée à part : mêlés, les livres (bien plus nombreux) cacheraient les vidéos.
  const lots = await Promise.all(doctypes.split(' ').map(async (doctype) => {
    const video = doctype === 'h';
    const cql = `(bib.title all ${words} or bib.author all ${words}) and bib.doctype any "${doctype}"`;
    const records = parseResponse(await fetchFrom(name, query(cql, video ? SEARCH_LIMIT : SEARCH_POOL), { as: 'text' }));
    return records
      .map((fields) => ({ fields, score: relevance(fields, text) }))
      .sort((a, b) => b.score - a.score || (b.fields.meta.annee ?? 0) - (a.fields.meta.annee ?? 0))
      .slice(0, video && doctypes !== 'h' ? VIDEO_SHARE : SEARCH_LIMIT);
  }));
  return lots.flat().map(({ fields, score }) => candidate(name, Math.round(score * 60) / 100, fields));
}
