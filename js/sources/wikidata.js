// Wikidata : liens vers les fiches GRoG, RPGGeek et BD Gest' d'un jeu ou d'une série, univers proposé.
// Ce n'est pas un adaptateur de notices (Wikidata n'a presque pas d'ISBN de JdR) : il travaille sur un nom
// (gamme, série ou titre), pas sur un code. Échantillons : docs/samples/wikidata-*.
// Un appel sans clé, CORS ouvert : une requête SPARQL qui cherche le nom (service « mwapi », libellé ou alias) et lit les entités trouvées.
// Jusqu'à S152, la recherche était un appel à part, à l'API de wikidata.org : elle refuse (429) après une quinzaine d'appels rapprochés, relevé le
// 2026-12-28 pendant une reprise ; le service de requêtes, une à la fois, ne le fait pas.
// S152 : les livres aussi, reconnus à leur titre et à leur auteur ; description, première parution, auteurs et article pour les pages de gamme et de série.

import { normalize } from '../search.js';
import { splitEdition } from '../words.js';
import { personKey } from '../names.js';
import { fetchFrom } from './common.js';

export const name = 'wikidata';

const SPARQL = 'https://query.wikidata.org/sparql';
const SEARCH_LIMIT = 10;
const GAP_MS = 300; // entre deux requêtes

let last = Promise.resolve();
/** Une requête à la fois, espacées. */
function paced(url) {
  const turn = last.then(() => fetchFrom(name, url));
  last = turn.catch(() => {}).then(() => new Promise((resolve) => { setTimeout(resolve, GAP_MS); }));
  return turn;
}
export const ask = (query) => paced(`${SPARQL}?${new URLSearchParams({ query, format: 'json' })}`);
export const idOf = ({ value }) => value.split('/').pop();

/** Adresses des fiches, d'après les « formatter URL » (P1630) des propriétés, relevées le 2026-12-20. */
export const LINKS = {
  grog: { label: 'GRoG', url: (id) => `https://www.legrog.org/${id}` },            // P14656
  rpggeek: { label: 'RPGGeek', url: (id) => `https://rpggeek.com/${id}` },         // P7226
  bdgest: { label: 'Bédéthèque', url: (id) => `https://www.bedetheque.com/serie-${id}-BD-.html` }, // P8619
};

/** Propriété exigée selon le type : un jeu présent au GRoG, une série présente chez BD Gest'. */
const REQUIRED = { jdr: 'grog', bd: 'bdgest', comics: 'bdgest', manga: 'bdgest' };
/** Un titre de roman ne suffit pas (homonymes, films) : l'œuvre doit aussi avoir l'auteur de la fiche. */
const WRITTEN = ['livre'];
export const handles = [...Object.keys(REQUIRED), ...WRITTEN];

const same = (a, b) => normalize(a).replace(/\s+/g, ' ').trim() === normalize(b).replace(/\s+/g, ' ').trim();

/** Identifiants dont le libellé ou un alias est exactement le nom cherché, le plus pertinent d'abord. */
export function exactItems(response, text) {
  const ranks = new Map();
  for (const { item, match, rang } of response?.results?.bindings ?? []) if (match && same(match.value, text)) ranks.set(idOf(item), Math.min(Number(rang?.value ?? 0), ranks.get(idOf(item)) ?? Infinity));
  return [...ranks].sort((a, b) => a[1] - b[1]).map(([id]) => id);
}

/** Texte entre guillemets de SPARQL : mêmes échappements que JSON. */
export const quoted = (text) => JSON.stringify(text.replace(/\s+/g, ' ').trim());

export const searchQuery = (text) => `SELECT ?item ?rang ?match ?label ?grog ?rpggeek ?bdgest ?univers ?franchise ?basedOn ?description ?parution ?creation ?auteur ?article WHERE {
  SERVICE wikibase:mwapi {
    bd:serviceParam wikibase:endpoint "www.wikidata.org" ; wikibase:api "EntitySearch" ; mwapi:search ${quoted(text)} ; mwapi:language "fr" ; mwapi:limit "${SEARCH_LIMIT}" .
    ?item wikibase:apiOutputItem mwapi:item . ?rang wikibase:apiOrdinal true . ?match wikibase:apiOutput "match/@text" .
  }
  { ?item wdt:P14656 ?grog } UNION { ?item wdt:P8619 ?bdgest } UNION { ?item wdt:P50 ?ecrivain }
  OPTIONAL { ?item rdfs:label ?label FILTER(LANG(?label) = "fr") }
  OPTIONAL { ?item wdt:P7226 ?rpggeek }
  OPTIONAL { ?item wdt:P1434/rdfs:label ?univers FILTER(LANG(?univers) = "fr") }
  OPTIONAL { ?item wdt:P8345/rdfs:label ?franchise FILTER(LANG(?franchise) = "fr") }
  OPTIONAL { ?item wdt:P144/rdfs:label ?basedOn FILTER(LANG(?basedOn) = "fr") }
  OPTIONAL { ?item schema:description ?description FILTER(LANG(?description) = "fr") }
  OPTIONAL { ?item wdt:P577 ?parution }
  OPTIONAL { ?item wdt:P571 ?creation }
  OPTIONAL { ?item (wdt:P50|wdt:P170|wdt:P178|wdt:P287)/rdfs:label ?auteur FILTER(LANG(?auteur) IN ("fr", "mul")) }
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://fr.wikipedia.org/> }
}`;

/**
 * Réponse SPARQL → œuvres { wikidata, label, ids: { grog, rpggeek, bdgest }, links, univers[] }, dans l'ordre
 * des identifiants trouvés par la recherche (le plus pertinent d'abord), filtrées selon le type.
 * writers : auteurs de la fiche, exigés pour un livre. monde (S152) : l'univers sûr (P1434, sinon P8345), le seul que la reprise propose.
 * Univers proposés, du plus précis au plus large : univers de fiction (P1434), franchise (P8345), inspiré de (P144).
 */
export function worksFromSparql(response, type, order = [], writers = []) {
  const works = new Map();
  for (const row of response?.results?.bindings ?? []) {
    const id = idOf(row.item);
    const work = works.get(id) ?? { wikidata: id, label: null, ids: {}, universes: { univers: [], franchise: [], basedOn: [] }, description: null, article: null, annees: [], auteurs: [] };
    work.label ??= row.label?.value ?? null;
    work.description ??= row.description?.value ?? null;
    work.article ??= row.article?.value ?? null;
    const year = Number((row.parution ?? row.creation)?.value.match(/^\d{4}/)?.[0]);
    if (year) work.annees.push(year);
    if (row.auteur && !work.auteurs.includes(row.auteur.value)) work.auteurs.push(row.auteur.value);
    for (const key of Object.keys(LINKS)) {
      // Un jeu peut avoir plusieurs identifiants RPGGeek (famille, jeu, produit) : le premier suffit.
      if (row[key] && !work.ids[key]) work.ids[key] = row[key].value;
    }
    for (const key of Object.keys(work.universes)) {
      const value = row[key]?.value;
      if (value && !work.universes[key].includes(value)) work.universes[key].push(value);
    }
    works.set(id, work);
  }
  const rank = (id) => (order.includes(id) ? order.indexOf(id) : order.length);
  return [...works.values()]
    .filter(({ ids, auteurs }) => (WRITTEN.includes(type) ? auteurs.some((one) => writers.some((other) => personKey(one) === personKey(other))) : ids[REQUIRED[type]]))
    .sort((a, b) => rank(a.wikidata) - rank(b.wikidata))
    .map(({ universes, annees, ...work }) => ({
      ...work,
      annee: annees.length ? Math.min(...annees) : null,
      monde: universes.univers[0] ?? universes.franchise[0] ?? null,
      links: Object.entries(LINKS).filter(([key]) => work.ids[key]).map(([key, { label, url }]) => ({ label, url: url(work.ids[key]) })),
      univers: [...new Set([...universes.univers, ...universes.franchise, ...universes.basedOn])],
    }));
}

const cache = new Map();

/** Œuvres Wikidata portant exactement ce nom, pour ce type ; [] si aucune. Résultat gardé pour la session. */
export async function findWorks(text, type, writers = []) {
  const query = text?.trim();
  if (!query || !handles.includes(type) || (WRITTEN.includes(type) && !writers.length)) return [];
  const key = [type, normalize(query), ...(WRITTEN.includes(type) ? writers.map(personKey) : [])].join('\u0000');
  if (!cache.has(key)) cache.set(key, lookup(query, type, writers).catch((error) => { cache.delete(key); throw error; }));
  return cache.get(key);
}

async function lookup(query, type, writers) {
  const response = await ask(searchQuery(query));
  const ids = exactItems(response, query);
  return ids.length ? worksFromSparql(response, type, ids, writers).filter(({ wikidata }) => ids.includes(wikidata)) : [];
}

/** « Chroniques Oubliées Contemporain 2e édition » → « Chroniques Oubliées Contemporain » (mention d'édition retirée). */
export const withoutEdition = (text) => splitEdition(text).name;

/** Noms à essayer pour une fiche : gamme (JdR) ou série, puis titre ; chacun aussi sans mention d'édition. */
export const namesFor = ({ type, meta }) => [...new Set(
  (type === 'jdr' ? [meta.gamme, meta.serie, meta.titre] : [meta.serie, meta.gamme, meta.titre])
    .filter(Boolean)
    .flatMap((name) => [name, withoutEdition(name)])
    .filter(Boolean),
)];

/** Première œuvre trouvée pour la fiche, en essayant ses noms dans l'ordre ; null sinon. */
export async function findForItem(item, names = namesFor(item)) {
  for (const text of names) {
    const [work] = await findWorks(text, item.type, item.meta.auteurs);
    if (work) return { ...work, query: text };
  }
  return null;
}

export const endQuery = (nom) => `SELECT ?item ?rang ?match ?fin WHERE {
  SERVICE wikibase:mwapi {
    bd:serviceParam wikibase:endpoint "www.wikidata.org" ; wikibase:api "EntitySearch" ; mwapi:search ${quoted(nom)} ; mwapi:language "fr" ; mwapi:limit "${SEARCH_LIMIT}" .
    ?item wikibase:apiOutputItem mwapi:item . ?rang wikibase:apiOrdinal true . ?match wikibase:apiOutput "match/@text" .
  }
  ?item wdt:P31/wdt:P279* wd:Q14406742 .
  OPTIONAL { ?item wdt:P582 ?fin }
}`;
/** Réponse → année de fin de la seule série dessinée de ce nom ; null : en cours, inconnue, ou plusieurs homonymes. */
export function endFromSparql(response, nom) {
  const ids = exactItems(response, nom);
  if (ids.length !== 1) return null;
  const years = response.results.bindings.filter(({ item }) => idOf(item) === ids[0]).map(({ fin }) => Number(fin?.value.match(/^\d{4}/)?.[0])).filter(Boolean);
  return years.length ? Math.max(...years) : null;
}
/** Année où une série dessinée a pris fin (P582, S180). Échantillon du 2026-12-31 : docs/samples/wikidata-serie-finie.json. */
export const endYear = async (nom) => endFromSparql(await ask(endQuery(nom)), nom);

/** Noms à essayer pendant la reprise (S152) : la gamme ou la série suffit, le titre d'un tome n'apprendrait rien de plus ; un livre essaie les deux. */
export function rangeNamesFor(item) {
  const { gamme, serie } = item.meta;
  const named = item.type === 'jdr' ? gamme || serie : serie || gamme;
  return !named || WRITTEN.includes(item.type) ? namesFor(item) : [...new Set([named, withoutEdition(named)])];
}
