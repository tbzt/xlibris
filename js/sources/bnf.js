// Catalogue général de la BnF, interface SRU, notices UNIMARC.
// Échantillons : docs/samples/bnf-*.xml. Appel direct depuis le navigateur (CORS ouvert).
// S31 : aussi les vidéos (DVD, Blu-ray), par code-barres EAN (zone 073) ou par titre (bnf-film-*.xml, bnf-serie-titre.xml).

import { parseCode } from '../isbn.js';
import { formFromBnf, genreFromBnf } from '../genre.js';
import { periodicalsOf, rankPeriodicals } from '../periodicals.js';
import { nameKey } from '../ranges.js';
import { relevance } from '../ranking.js';
import { candidate, fetchFrom, imageAt, languageFrom, yearFrom } from './common.js';
import { authors, categoryOfRecord, contributors, fieldsOf, first, heightCm, names, pages, price, rangeFromParent, rawCoded, recueilName, sameText, seriesOf, summary, valueOf } from './unimarc.js';

export const name = 'bnf';
export const handles = ['livre', 'bd', 'comics', 'jdr', 'film', 'serie'];
/** Codes lus : ISBN (livres) et EAN / UPC (vidéos ; les disques restent à Discogs et MusicBrainz). */
export const codes = ['isbn', 'ean', 'upc'];

const ENDPOINT = 'https://catalogue.bnf.fr/api/SRU?version=1.2&operation=searchRetrieve&recordSchema=unimarcXchange';
const MARC = 'info:lc/xmlns/marcxchange-v2';
const SEARCH_LIMIT = 10;
const SEARCH_POOL = 30;
const VIDEO_SHARE = 5; // vidéos gardées dans une recherche mêlée (S31) // la BnF ne classe pas par pertinence : on trie localement un lot plus large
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
      contributions: contributors(record, 'film', 'bnf'), // S131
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

const unbracket = (text) => text?.replace(/^\[|\]$/g, '').trim() || null;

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
  const coded = first(record, '100', 'a');
  const type = categoryOfRecord(record);
  const rpg = type === 'jdr';
  // Numérotée, la zone 461 reste une série (tome) ; sinon, pour un jeu de rôle, elle nomme la gamme.
  const volume = recueil ? { sousTitre: unbracket(first(record, '200', 'e')), serie: null, tome: null } : seriesOf(record, { rpg });
  const range = rpg && !recueil && !volume.serie ? rangeFromParent(first(record, '461', 't')) : { gamme: null, edition: null };
  const collection = first(record, '225', 'a')?.replace(/\s*\.$/, '') ?? null;
  // Une collection qui répète la gamme ou la série n'apprend rien.
  const repeated = collection && ((range.gamme && rangeFromParent(collection).gamme === range.gamme) || (volume.serie && sameText(collection, volume.serie)));

  return {
    ...(type ? { type } : {}), // catégorie proposée, modifiable avant l'ajout
    meta: {
      titre: recueil ?? volume.titre,
      sousTitre: volume.sousTitre,
      auteurs: authors(record),
      contributions: contributors(record, type, 'bnf'), // S131
      editeur: first(record, '214', 'c') ?? first(record, '210', 'c'),
      collection: repeated ? null : collection,
      serie: volume.serie,
      gamme: recueil ?? range.gamme,
      edition: recueil ? first(record, '010', 'b') : range.edition,
      titreOriginal: first(record, '454', 't')?.replace(/\s*\.$/, '') ?? null, // S50 : traduction de…
      tome: volume.tome,
      annee: yearFrom(coded?.slice(9, 13)) ?? yearFrom(first(record, '214', 'd') ?? first(record, '210', 'd')),
      pages: pages(first(record, '215', 'a')),
      hauteur: heightCm(first(record, '215', 'd')), // S132
      langue: languageFrom(first(record, '101', 'a')),
      prixInitial: price(first(record, '010', 'd'), name),
      // S22 : roman, essai, poésie… (cadre de classement 686, sinon zone 105 ; voir js/genre.js)
      genre: genreFromBnf({ classification: fieldsOf(record, '686').map((subs) => valueOf(subs, 'a')), coded: rawCoded(record, '105') }),
      forme: formFromBnf({ classification: fieldsOf(record, '686').map((subs) => valueOf(subs, 'a')), coded: rawCoded(record, '105') }), // S122
    },
    ids: {
      isbn: isbn?.isbn13 ?? null,
      bnfArk: record.getAttribute('id'),
    },
    notes: summary(record), // S189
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

// Couvertures du Catalogue général (S51) : service officiel, CORS ouvert, sans clé, Licence Ouverte (source et date gardées dans
// la provenance de la fiche). Annoncé « en version bêta », adresses susceptibles de changer (page lue le 2026-12-22).
const COVERS = 'https://openapi.bnf.fr/couverture/image/image/recupererImage';
const COVERS_CHECKED = 3;

/**
 * Couverture d'une notice, demandée par son ark et jamais par l'ISBN : le service a rendu une image pour l'ISBN
 * 0000000000000 (essai du 2026-12-22). Sans couverture, il répond une erreur 500, comme l'annonce sa documentation.
 */
export const coverUrl = (ark) => `${COVERS}?idArk=${ark}&couverture=1&taille=originale&largeur=500&hauteur=500`;
const withCovers = (records) => Promise.all(records.map(async (fields, index) => {
  if (index >= COVERS_CHECKED || !fields.ids.bnfArk) return fields;
  return { ...fields, meta: { ...fields.meta, couvertureUrl: await imageAt(coverUrl(fields.ids.bnfArk)) } };
}));

/** La BnF indexe l'ISBN tel qu'imprimé : un livre d'avant 2007 n'est connu que par son ISBN-10. Sans les couvertures. */
export async function noticesOfIsbn(isbn) {
  const { isbn13, isbn10 } = parseCode(isbn);
  const forms = [isbn13, isbn10].filter(Boolean).map((form) => `bib.isbn adj "${form}"`);
  return parseResponse(await fetchFrom(name, query(forms.join(' or '), SEARCH_LIMIT), { as: 'text' }));
}

export async function lookupByCode(code) {
  const parsed = parseCode(code);
  if (!parsed) return [];
  if (parsed.kind !== 'isbn') {
    // Vidéos (S31) : la zone 073 garde l'EAN imprimé ; un UPC (12 chiffres) est aussi essayé précédé de 0.
    const forms = [parsed.code, parsed.kind === 'upc' && `0${parsed.code}`].filter(Boolean).map((form) => `bib.ean all "${form}"`);
    const records = parseResponse(await fetchFrom(name, query(forms.join(' or '), SEARCH_LIMIT), { as: 'text' }));
    return (await withCovers(records.filter(({ type }) => type))).map((fields) => candidate(name, 0.9, { ...fields, ids: { ...fields.ids, ean: fields.ids.ean ?? parsed.code } }));
  }
  return (await withCovers(await noticesOfIsbn(parsed.isbn13))).map((fields) => candidate(name, 0.9, { ...fields, ids: { ...fields.ids, isbn: parsed.isbn13 } }));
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
    const ask = async (condition) => parseResponse(await fetchFrom(name, query(`${condition} and bib.doctype any "${doctype}"`, video ? SEARCH_LIMIT : SEARCH_POOL), { as: 'text' }));
    let records = await ask(`(bib.title all ${words} or bib.author all ${words})`);
    // S50 : titre et auteur, ou titre et éditeur, mêlés (« shadowrun descartes ») : aucun des deux index n'a tous les mots.
    if (!records.length && /\S\s+\S/.test(text.trim())) records = await ask(`bib.anywhere all ${words}`);
    return records
      .map((fields) => ({ fields, score: relevance(fields, text) }))
      .sort((a, b) => b.score - a.score || (b.fields.meta.annee ?? 0) - (a.fields.meta.annee ?? 0))
      .slice(0, video && doctypes !== 'h' ? VIDEO_SHARE : SEARCH_LIMIT);
  }));
  return lots.flat().map(({ fields, score }) => candidate(name, Math.round(Math.min(1, score) * 60) / 100, fields));
}

const EDITIONS_LIMIT = 30;
/** Notices des éditions d'un livre qui portent un ISBN (S123), sans leurs couvertures ; une seule requête. */
export async function editionsOf(title, author) {
  const cql = `bib.title all ${quoted(title)} and bib.author all ${quoted(author)} and bib.doctype any "a"`;
  return parseResponse(await fetchFrom(name, query(cql, EDITIONS_LIMIT), { as: 'text' })).filter(({ ids }) => ids.isbn);
}

// La veille (S180, js/watch.js). Échantillons du 2026-12-31 : docs/samples/bnf-veille-auteur.xml, bnf-veille-serie.xml, bnf-veille-avant.xml.
const NEWS_LIMIT = 100;
const KNOWN_LIMIT = 100;
const MAX_TITLES = 12;
const about = ({ sorte, nom }) => `bib.${sorte === 'auteur' ? 'author' : 'title'} all ${quoted(nom)}`;
const MANY = 3; // au-delà, un collectif où l'auteur suivi n'est qu'un nom parmi d'autres
/**
 * Une notice pour la veille. Les plus récentes sont provisoires : leurs auteurs y sont sans rôle (702 sans $4), ce qu'une fiche ne reprendrait pas ;
 * ici, ils disent seulement de qui est le livre. Ni coffret, ni tirage promotionnel (moins d'un euro).
 */
export function newsFields(record) {
  const fields = recordToFields(record);
  if (!fields?.meta || /coffret/i.test(`${first(record, '010', 'b')} ${first(record, '215', 'a')} ${first(record, '205', 'a')}`) || fields.meta.prixInitial?.montant < 1) return null;
  const { titre, sousTitre, serie } = fields.meta;
  // « Long London », tome 2, « J'entends un nouveau monde » : le sous-titre est le titre du tome, et la réédition se reconnaît à lui.
  const own = serie && sousTitre && sameText(titre, serie) ? { titre: sousTitre.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()), sousTitre: null } : {};
  const said = fields.meta.auteurs?.length ? fields.meta.auteurs : names(record, ['700', '701', '702'], [null]);
  const auteurs = said.filter((nom, index) => said.findIndex((other) => sameText(other, nom)) === index);
  return { ...fields, meta: { ...fields.meta, ...own, auteurs: fields.meta.auteurs?.length || auteurs.length <= MANY ? auteurs : [] } };
}
export function parseNews(xml) {
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.querySelector('parsererror')) throw new Error('bnf : réponse XML illisible');
  return [...document.getElementsByTagNameNS(MARC, 'record')].map(newsFields).filter(Boolean);
}
const readNews = async (cql, limit) => parseNews(await fetchFrom(name, query(`${cql} and bib.doctype any "a"`, limit), { as: 'text' }));
/** Notices des dernières années (years) d'un auteur ou d'une série suivis ; une seule requête. */
export const recentRecords = (sujet, years) => readNews(`${about(sujet)} and bib.publicationdate any "${years.join(' ')}"`, NEWS_LIMIT);
/** Notices plus anciennes des mêmes titres (avant l'année before) : elles disent si la nouveauté est une réédition ; une seule requête. */
export const olderRecords = (sujet, titles, before) => readNews(`${sujet.sorte === 'auteur' ? `${about(sujet)} and ` : ''}(${[...new Set(titles)].slice(0, MAX_TITLES).map((title) => `bib.title all ${quoted(title)}`).join(' or ')}) and bib.publicationdate < "${before}"`, KNOWN_LIMIT);
export const WATCHED_TITLES = MAX_TITLES;

const PERIODICALS_LIMIT = 30;
/** Titres de périodiques (S170), une proposition par numérotation ; aucun numéro : la BnF ne les décrit pas. Une seule requête. */
export async function searchPeriodicals(text) {
  const xml = await fetchFrom(name, query(`bib.title all ${quoted(text.trim())} and bib.recordtype any "per"`, PERIODICALS_LIMIT), { as: 'text' });
  const document = new DOMParser().parseFromString(xml, 'application/xml');
  if (document.querySelector('parsererror')) throw new Error('bnf : réponse XML illisible');
  return rankPeriodicals([...document.getElementsByTagNameNS(MARC, 'record')].flatMap(periodicalsOf), text);
}

const RANGE_LIMIT = 200;

/** Notice d'une gamme demandée : l'ensemble parent porte son nom, ou, sans parent, le titre commence par lui (livre de base). */
export function belongsToRange({ meta }, range) {
  const wanted = nameKey(range);
  const parent = nameKey(meta.gamme ?? meta.serie ?? '');
  const starts = (text) => `${text} `.startsWith(`${wanted} `);
  return starts(parent) || (!parent && starts(nameKey(meta.titre)));
}

/**
 * Volumes d'une gamme de jeu de rôle (S55), surtout anciens : sujet « jeux de rôle », nom de la gamme dans le titre ou
 * l'ensemble parent. Échantillon : docs/samples/bnf-gamme.xml. { volumes, lus, total } ; une seule requête.
 */
export async function searchRange(range) {
  const cql = `bib.title all ${quoted(range.trim())} and bib.subject all "jeux de rôle" and bib.doctype any "a"`;
  const xml = await fetchFrom(name, query(cql, RANGE_LIMIT), { as: 'text' });
  const records = parseResponse(xml);
  const volumes = records.filter((fields) => belongsToRange(fields, range)).map(({ meta, ids }) => ({
    titre: meta.titre,
    sousTitre: meta.sousTitre,
    editeur: meta.editeur,
    annee: meta.annee,
    langue: meta.langue,
    isbn: ids.isbn,
    url: ids.bnfArk ? `https://catalogue.bnf.fr/${ids.bnfArk}` : null,
  }));
  return { volumes, lus: volumes.length, total: Number(xml.match(/numberOfRecords>(\d+)</)?.[1]) || records.length };
}
