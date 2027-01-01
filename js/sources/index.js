// Registre des adaptateurs, dans l'ordre de priorité indicatif de BRIEF.md § 4.
// Google Books n'est interrogé que si la clé de l'utilisateur est saisie (Réglages).

import * as bnf from './bnf.js';
import * as sudoc from './sudoc.js';
import * as openlibrary from './openlibrary.js';
import * as googlebooks from './googlebooks.js';
import * as inventaire from './inventaire.js';
import * as musicbrainz from './musicbrainz.js';
import * as discogs from './discogs.js';
import * as wikidatagames from './wikidatagames.js';
import { isPeriodical, parseCode } from '../isbn.js';
import { KEY_SERVICES, getKey } from '../keys.js';
import { SITE_LABELS } from './productpage.js';
import { CAMPAIGN_LABELS } from './campaign.js';

const ALL_SOURCES = [bnf, sudoc, openlibrary, googlebooks, inventaire, discogs, musicbrainz, wikidatagames]; // S35 : jeux de société par Wikidata
const MUSIC = ['cd', 'vinyle'];

export const SOURCE_LABELS = { bnf: 'BnF', sudoc: 'Sudoc', inventaire: 'Inventaire', openlibrary: 'Open Library', googlebooks: 'Google Books', musicbrainz: 'MusicBrainz', discogs: 'Discogs', wikidata: 'Wikidata', wikipedia: 'Wikipédia', 'prefixe-isbn': 'Préfixe ISBN (déduit)', 'vos-volumes': 'Vos autres volumes (déduit)', relecture: 'Relecture de la bibliothèque (déduit)', page: 'Page produit', 'code-barres': 'Code-barres', photo: 'Page lue en photo', tableur: 'Import d\'un tableur', ...SITE_LABELS, ...CAMPAIGN_LABELS };

/** Clés saisies sur cet appareil, à passer aux adaptateurs (interface BRIEF.md § 4). */
export const currentKeys = () => Object.fromEntries(KEY_SERVICES.map(({ id }) => [id, getKey(id)]));

/** Sources utilisables : celles qui exigent une clé ne sont gardées que si elle est saisie. */
export function activeSources(keys = currentKeys()) {
  return ALL_SOURCES.filter((source) => !source.requiresKey || keys[source.requiresKey]);
}

/** Codes lus par une source : déclarés (BnF : ISBN et EAN, S31), sinon ISBN pour les livres, EAN / UPC pour les disques. */
const codesOf = (source) => source.codes ?? (source.handles.some((type) => MUSIC.includes(type)) ? ['ean', 'upc'] : ['isbn']);

/**
 * Sources à interroger pour un code : ISBN → livres ; EAN / UPC hors ISBN → disques, vidéos et jeux. code (S50) : un code
 * de magazine (977, 378, 379) n'est pas demandé aux sources de disques et de jeux, où il ne peut mener qu'à une erreur.
 */
export function sourcesForCode(kind, keys = currentKeys(), code = null) {
  return activeSources(keys).filter((source) => codesOf(source).includes(kind) && (!isPeriodical(code) || source === bnf));
}

const ARTICLES = { bnf: 'la ', sudoc: 'le ', grog: 'le ' };
/** Nom d'une source dans une phrase : « la BnF », « Open Library ». */
export const sourcePhrase = (name) => `${ARTICLES[name] ?? ''}${SOURCE_LABELS[name] ?? name}`;

/** Interroge les sources pour un code ; retourne { [source]: [candidats] } (une source en erreur est ignorée). */
export const lookupGroups = async (code) => (await lookupReport(code)).groups;

/** Comme lookupGroups, en disant quelles sources n'ont pas répondu (S113) : { groups, pannes: [source] }. */
export async function lookupReport(code) {
  const parsed = parseCode(code);
  if (!parsed) return { groups: {}, pannes: [] };
  const value = parsed.kind === 'isbn' ? parsed.isbn13 : (parsed.kind === 'upc' ? `0${parsed.code}` : parsed.code);
  const keys = currentKeys();
  const sources = sourcesForCode(parsed.kind, keys, parsed.code);
  const outcomes = await Promise.allSettled(sources.map((source) => source.lookupByCode(value, keys)));
  if (outcomes.length && outcomes.every(({ status }) => status === 'rejected')) throw new Error('aucune source n\'a répondu');
  return {
    groups: Object.fromEntries(sources.map(({ name }, index) => [name, outcomes[index].value ?? []])),
    // S120 : une notice partielle (genres MusicBrainz non reçus) compte comme une panne : redemandée dans sept jours.
    pannes: sources.filter((source, index) => outcomes[index].status === 'rejected' || outcomes[index].value?.some(({ partiel }) => partiel)).map(({ name }) => name),
  };
}
