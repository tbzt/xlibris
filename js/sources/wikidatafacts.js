// Wikidata (S152) : qui est cette personne, qu'est-ce que cet univers. Quelques faits pour les pages de l'Index, jamais écrits dans les fiches.
// Échantillon : docs/samples/wikidata-personne.json.
//
// Une personne n'est cherchée que par son numéro d'autorité (ISNI, BnF, IdRef), donné par la notice d'un volume : jamais par son nom, qui
// désigne aussi ses homonymes. Un univers l'est par les œuvres de vos fiches qui s'y passent, sinon par son nom exact, parmi les univers de
// fiction seulement (un univers saisi à la main n'a pas d'œuvre identifiée). La réponse est gardée trois mois sur l'appareil.

import { normalize } from '../search.js';
import { ask, exactItems, idOf, quoted } from './wikidata.js';

const KEEP_DAYS = 90;
const KEEP_MAX = 400;
const STORE_KEY = 'bibliotheque.wikidata';

const NOID = '0123456789bcdfghjkmnpqrstvwxz';
/** Wikidata écrit le numéro BnF avec sa clé (« 11911659m »), la notice sans (« 11911659 »). Clé de l'identifiant ARK, sur « cb » + numéro. */
export const bnfWithKey = (number) => number + NOID[[...`cb${number}`].reduce((sum, char, index) => sum + NOID.indexOf(char) * (index + 1), 0) % 29];

const SCHEMES = { isni: ['P213', String], bnf: ['P268', bnfWithKey], idref: ['P269', String] };
const isNumber = (value) => /^\d{6,15}[\dX]?$/.test(value ?? '');

export function personQuery(autorite) {
  const known = Object.entries(SCHEMES).filter(([scheme]) => isNumber(autorite?.[scheme]));
  if (!known.length) return null;
  return `SELECT ?item ?nom ?description ?naissance ?naissanceP ?mort ?mortP ?pays ?article WHERE {
  ${known.map(([scheme, [property, write]]) => `{ ?item wdt:${property} "${write(autorite[scheme])}" }`).join(' UNION ')}
  OPTIONAL { ?item rdfs:label ?nom FILTER(LANG(?nom) IN ("fr", "mul")) }
  OPTIONAL { ?item schema:description ?description FILTER(LANG(?description) = "fr") }
  OPTIONAL { ?item p:P569/psv:P569 [ wikibase:timeValue ?naissance ; wikibase:timePrecision ?naissanceP ] }
  OPTIONAL { ?item p:P570/psv:P570 [ wikibase:timeValue ?mort ; wikibase:timePrecision ?mortP ] }
  OPTIONAL { ?item wdt:P27/rdfs:label ?pays FILTER(LANG(?pays) = "fr") }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> }
} LIMIT 100`;
}

/** Année d'une date ; null si Wikidata ne la connaît pas à l'année près (précision sous 9 : décennie, siècle). */
const yearOf = (value, precision) => (value && Number(precision) >= 9 ? Number(value.match(/^-?\d+/)[0]) : null);
const values = (rows, key) => [...new Set(rows.map((row) => row[key]?.value).filter(Boolean))];

/** Réponse → { wikidata, description, naissance, mort, pays, article }, ou null : personne, ou deux personnes pour ces numéros. */
export function personFromSparql(response) {
  const rows = response?.results?.bindings ?? [];
  const ids = [...new Set(rows.map((row) => idOf(row.item)))];
  if (ids.length !== 1) return null;
  const years = (key) => [...new Set(rows.map((row) => yearOf(row[key]?.value, row[`${key}P`]?.value)).filter((year) => year !== null))];
  const only = (list) => (list.length === 1 ? list[0] : null); // deux dates : les sources de Wikidata se contredisent, on n'en choisit pas
  return { wikidata: ids[0], description: values(rows, 'description')[0] ?? null, naissance: only(years('naissance')), mort: only(years('mort')), pays: values(rows, 'pays'), article: values(rows, 'article')[0] ?? null };
}

export const universeQuery = (works) => `SELECT ?item ?nom ?description ?auteur ?article WHERE {
  VALUES ?oeuvre { ${works.map((id) => `wd:${id}`).join(' ')} }
  ?oeuvre wdt:P1434|wdt:P8345 ?item .
  ?item rdfs:label ?nom FILTER(LANG(?nom) = "fr")
  OPTIONAL { ?item schema:description ?description FILTER(LANG(?description) = "fr") }
  OPTIONAL { ?item (wdt:P170|wdt:P50)/rdfs:label ?auteur FILTER(LANG(?auteur) IN ("fr", "mul")) }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> }
} LIMIT 200`;

/** Univers de fiction (Q559618) que la recherche donne pour ce nom : « Dune » est aussi une planète, un film, une franchise. */
export const universeNameQuery = (nom) => `SELECT ?item ?rang ?match ?description ?auteur ?article WHERE {
  SERVICE wikibase:mwapi {
    bd:serviceParam wikibase:endpoint "www.wikidata.org" ; wikibase:api "EntitySearch" ; mwapi:search ${quoted(nom)} ; mwapi:language "fr" ; mwapi:limit "20" .
    ?item wikibase:apiOutputItem mwapi:item . ?rang wikibase:apiOrdinal true . ?match wikibase:apiOutput "match/@text" .
  }
  FILTER EXISTS { ?item wdt:P31/wdt:P279* wd:Q559618 }
  OPTIONAL { ?item schema:description ?description FILTER(LANG(?description) = "fr") }
  OPTIONAL { ?item (wdt:P170|wdt:P50)/rdfs:label ?auteur FILTER(LANG(?auteur) IN ("fr", "mul")) }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> }
} LIMIT 200`;

const plain = (text) => normalize(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export function universeFromSparql(response, nom) {
  return onlyUniverse((response?.results?.bindings ?? []).filter((row) => plain(row.nom?.value ?? '') === plain(nom)));
}
/** Même réponse, cherchée par le nom ; null si deux univers le portent. */
export function universeFromName(response, nom) {
  const ids = exactItems(response, nom);
  return onlyUniverse((response?.results?.bindings ?? []).filter((row) => ids.includes(idOf(row.item))));
}
function onlyUniverse(rows) {
  const ids = [...new Set(rows.map((row) => idOf(row.item)))];
  if (ids.length !== 1) return null;
  return { wikidata: ids[0], description: values(rows, 'description')[0] ?? null, auteurs: values(rows, 'auteur').slice(0, 3), article: values(rows, 'article')[0] ?? null };
}

// ——— Gardé sur l'appareil : ces pages s'ouvrent souvent, Wikidata n'a pas à répondre chaque fois ———

function readKept() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) ?? {}; } catch { return {}; }
}
/** Réponse gardée, sinon demandée ; « rien trouvé » se garde aussi. */
export async function remembered(key, load, now = Date.now()) {
  const kept = readKept()[key];
  if (kept && now - kept.le < KEEP_DAYS * 86400000) return kept.dit;
  const dit = await load();
  const all = Object.entries({ ...readKept(), [key]: { le: now, dit } }).sort(([, a], [, b]) => b.le - a.le).slice(0, KEEP_MAX);
  try { localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(all))); } catch { /* stockage plein ou refusé : redemandé la prochaine fois */ }
  return dit;
}

/** Les faits d'une personne, ou null sans numéro d'autorité. */
export async function personFacts(autorite) {
  const query = personQuery(autorite);
  if (!query) return null;
  const key = `personne:${Object.keys(SCHEMES).filter((scheme) => autorite[scheme]).map((scheme) => `${scheme}${autorite[scheme]}`).join(',')}`;
  return remembered(key, async () => personFromSparql(await ask(query)));
}

/** Les faits d'un univers, par les œuvres Wikidata (ids.wikidata) des volumes qui le portent, sinon par son nom. */
export async function universeFacts(nom, works) {
  const ids = [...new Set(works)].filter((id) => /^Q\d+$/.test(id)).sort().slice(0, 20);
  return remembered(`univers:${plain(nom)}:${ids.join()}`, async () => (ids.length ? universeFromSparql(await ask(universeQuery(ids)), nom) : null)
    ?? universeFromName(await ask(universeNameQuery(nom)), nom));
}
