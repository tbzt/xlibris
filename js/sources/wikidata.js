// Wikidata : liens vers les fiches GRoG, RPGGeek et BD Gest' d'un jeu ou d'une série, univers proposé.
// Ce n'est pas un adaptateur de notices (Wikidata n'a presque pas d'ISBN de JdR) : il travaille sur un nom
// (gamme, série ou titre), pas sur un code. Échantillons : docs/samples/wikidata-*.
// Deux appels sans clé, CORS ouvert : recherche d'entités (nom exact, libellé ou alias), puis requête SPARQL
// limitée aux entités trouvées (rapide : pas de parcours des libellés de toute la base).

import { normalize } from '../search.js';
import { fetchFrom } from './common.js';

export const name = 'wikidata';

const API = 'https://www.wikidata.org/w/api.php';
const SPARQL = 'https://query.wikidata.org/sparql';
const SEARCH_LIMIT = 10;

/** Adresses des fiches, d'après les « formatter URL » (P1630) des propriétés, relevées le 2026-12-20. */
export const LINKS = {
  grog: { label: 'GRoG', url: (id) => `https://www.legrog.org/${id}` },            // P14656
  rpggeek: { label: 'RPGGeek', url: (id) => `https://rpggeek.com/${id}` },         // P7226
  bdgest: { label: 'Bédéthèque', url: (id) => `https://www.bedetheque.com/serie-${id}-BD-.html` }, // P8619
};

/** Propriété exigée selon le type : un jeu présent au GRoG, une série présente chez BD Gest'. */
const REQUIRED = { jdr: 'grog', bd: 'bdgest', comics: 'bdgest' };
export const handles = Object.keys(REQUIRED);

const same = (a, b) => normalize(a).replace(/\s+/g, ' ').trim() === normalize(b).replace(/\s+/g, ' ').trim();

/** Réponse de wbsearchentities → identifiants dont le libellé ou un alias est exactement le nom cherché. */
export const exactMatches = (response, text) => (response?.search ?? [])
  .filter(({ match }) => match?.text && same(match.text, text))
  .map(({ id }) => id);

export const sparqlFor = (ids) => `SELECT ?item ?label ?grog ?rpggeek ?bdgest ?univers ?franchise ?basedOn WHERE {
  VALUES ?item { ${ids.map((id) => `wd:${id}`).join(' ')} }
  { ?item wdt:P14656 ?grog } UNION { ?item wdt:P8619 ?bdgest }
  OPTIONAL { ?item rdfs:label ?label FILTER(LANG(?label) = "fr") }
  OPTIONAL { ?item wdt:P7226 ?rpggeek }
  OPTIONAL { ?item wdt:P1434/rdfs:label ?univers FILTER(LANG(?univers) = "fr") }
  OPTIONAL { ?item wdt:P8345/rdfs:label ?franchise FILTER(LANG(?franchise) = "fr") }
  OPTIONAL { ?item wdt:P144/rdfs:label ?basedOn FILTER(LANG(?basedOn) = "fr") }
}`;

/**
 * Réponse SPARQL → œuvres { wikidata, label, ids: { grog, rpggeek, bdgest }, links, univers[] }, dans l'ordre
 * des identifiants trouvés par la recherche (le plus pertinent d'abord), filtrées selon le type.
 * Univers proposés, du plus précis au plus large : univers de fiction (P1434), franchise (P8345), inspiré de (P144).
 */
export function worksFromSparql(response, type, order = []) {
  const works = new Map();
  for (const row of response?.results?.bindings ?? []) {
    const id = row.item.value.split('/').pop();
    const work = works.get(id) ?? { wikidata: id, label: null, ids: {}, universes: { univers: [], franchise: [], basedOn: [] } };
    work.label ??= row.label?.value ?? null;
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
    .filter(({ ids }) => ids[REQUIRED[type]])
    .sort((a, b) => rank(a.wikidata) - rank(b.wikidata))
    .map(({ universes, ...work }) => ({
      ...work,
      links: Object.entries(LINKS).filter(([key]) => work.ids[key]).map(([key, { label, url }]) => ({ label, url: url(work.ids[key]) })),
      univers: [...new Set([...universes.univers, ...universes.franchise, ...universes.basedOn])],
    }));
}

const cache = new Map();

/** Œuvres Wikidata portant exactement ce nom, pour ce type ; [] si aucune. Résultat gardé pour la session. */
export async function findWorks(text, type) {
  const query = text?.trim();
  if (!query || !REQUIRED[type]) return [];
  const key = `${type}\u0000${normalize(query)}`;
  if (!cache.has(key)) cache.set(key, lookup(query, type).catch((error) => { cache.delete(key); throw error; }));
  return cache.get(key);
}

async function lookup(query, type) {
  const params = new URLSearchParams({
    action: 'wbsearchentities', search: query, language: 'fr', uselang: 'fr', limit: SEARCH_LIMIT, format: 'json', origin: '*',
  });
  const ids = exactMatches(await fetchFrom(name, `${API}?${params}`), query);
  if (!ids.length) return [];
  const url = `${SPARQL}?${new URLSearchParams({ query: sparqlFor(ids), format: 'json' })}`;
  return worksFromSparql(await fetchFrom(name, url), type, ids);
}

/** « Chroniques Oubliées Contemporain 2e édition » → « Chroniques Oubliées Contemporain » (mention d'édition retirée). */
export const withoutEdition = (text) => text
  .replace(/[\s,:(–-]*\b(\d+\s*(e|è|ème|eme|ère|re|nd|rd|th)|nouvelle|seconde|deuxième|troisième|quatrième|cinquième)\s+[ée]dition\b\)?\s*$/i, '')
  .trim();

/** Noms à essayer pour une fiche : gamme (JdR) ou série, puis titre ; chacun aussi sans mention d'édition. */
export const namesFor = ({ type, meta }) => [...new Set(
  (type === 'jdr' ? [meta.gamme, meta.serie, meta.titre] : [meta.serie, meta.gamme, meta.titre])
    .filter(Boolean)
    .flatMap((name) => [name, withoutEdition(name)])
    .filter(Boolean),
)];

/** Première œuvre trouvée pour la fiche, en essayant ses noms dans l'ordre ; null sinon. */
export async function findForItem(item) {
  for (const text of namesFor(item)) {
    const [work] = await findWorks(text, item.type);
    if (work) return { ...work, query: text };
  }
  return null;
}
