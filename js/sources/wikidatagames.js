// Jeux de société par Wikidata (S35) : recherche par titre, et par code-barres quand Wikidata le connaît (P3962).
// Sans clé, CORS ouvert (en-tête vérifié le 2026-12-20). Échantillons réels : docs/samples/wikidata-jeux-*.json.
//
// Couverture relevée le 2026-12-20 : 4 554 éléments « jeu de société » (Q131436), dont 1 744 avec un nombre de joueurs,
// 701 avec une durée, 494 avec un code-barres, 3 644 avec un identifiant BoardGameGeek. Utile pour les jeux connus ;
// une page Philibert reste plus complète pour un jeu récent.
//
// Trois appels au plus par recherche : entités trouvées (wbsearchentities, ou recherche haswbstatement pour un code),
// leurs propriétés (wbgetentities), puis les libellés des auteurs et des genres.
// L'éditeur n'est pas repris : Wikidata liste les éditeurs de tous les pays, sans dire lequel publie l'édition française
// (Château Combo : Kosmos en premier, Catch Up Games absent).

import { candidate, fetchFrom, yearFrom } from './common.js';

export const name = 'wikidata';
export const handles = ['jeu'];
export const codes = ['ean', 'upc'];

const API = 'https://www.wikidata.org/w/api.php';
const LABEL = 'Wikidata';
const SEARCH_LIMIT = 20;
const SHOWN = 7;

/** Natures retenues comme jeux (libellés relevés le 2026-12-20). */
export const GAME_TYPES = new Set([
  'Q131436', // jeu de société
  'Q142714', // jeu de cartes
  'Q3244175', // jeu de table
  'Q1150710', // jeu de stratégie
]);
// Concepteurs : la propriété varie d'un jeu à l'autre (conçu par, créé par, auteur, développé par).
const DESIGNERS = ['P287', 'P170', 'P50', 'P178'];
const UNITS = { Q7727: 1, Q25235: 60 }; // minute, heure

const api = (params) => `${API}?${new URLSearchParams({ ...params, format: 'json', origin: '*' })}`;
const claimsOf = (entity, property) => (entity.claims?.[property] ?? [])
  .filter(({ rank }) => rank !== 'deprecated')
  .map(({ mainsnak }) => mainsnak?.datavalue?.value)
  .filter((value) => value != null);
const ids = (entity, property) => claimsOf(entity, property).map((value) => value.id).filter(Boolean);
const amount = (value) => (value?.amount != null ? Number(value.amount) : null);
const first = (entity, property) => amount(claimsOf(entity, property)[0]);
const labelOf = (entity) => entity?.labels?.fr?.value ?? entity?.labels?.en?.value ?? null;

/** Une entité de jeu ? */
export const isGame = (entity) => ids(entity, 'P31').some((type) => GAME_TYPES.has(type));

/** Durées (P2047) en minutes : une valeur, ou deux (minimum et maximum). */
function durations(entity) {
  const minutes = claimsOf(entity, 'P2047')
    .map((value) => amount(value) * (UNITS[value.unit?.split('/').at(-1)] ?? NaN))
    .filter(Number.isFinite);
  return minutes.length ? [Math.min(...minutes), Math.max(...minutes)] : [null, null];
}

/** Identifiants des auteurs et genres d'entités, pour un seul appel de libellés. */
export const referencedIds = (entities) => [...new Set(entities.flatMap((entity) => [
  ...DESIGNERS.flatMap((property) => ids(entity, property)), ...ids(entity, 'P136'),
]))];

/** Entité de jeu (+ libellés { id: entité }) → champs de l'interface commune. */
export function gameToFields(entity, labels = {}) {
  const designers = DESIGNERS.flatMap((property) => ids(entity, property)).map((id) => labelOf(labels[id])).filter(Boolean);
  const [dureeMin, dureeMax] = durations(entity);
  const gtin = claimsOf(entity, 'P3962').map(String).find((code) => /^\d{12,13}$/.test(code));
  return {
    type: 'jeu',
    meta: {
      titre: labelOf(entity),
      auteurs: [...new Set(designers)],
      annee: yearFrom(claimsOf(entity, 'P577')[0]?.time),
      genre: labelOf(labels[ids(entity, 'P136')[0]]),
      joueursMin: first(entity, 'P1872'),
      joueursMax: first(entity, 'P1873'),
      dureeMin,
      dureeMax,
      ageMin: first(entity, 'P2899'),
    },
    ids: {
      ean: gtin?.length === 12 ? `0${gtin}` : gtin ?? null,
      wikidata: entity.id,
      bggId: claimsOf(entity, 'P2339').map(String)[0] ?? null,
    },
  };
}

/** Entités de jeux (dans l'ordre des identifiants) → candidats, libellés compris. */
async function candidatesFor(qids, confidence) {
  if (!qids.length) return [];
  const { entities = {} } = await fetchFrom(LABEL, api({ action: 'wbgetentities', ids: qids.join('|'), props: 'labels|claims', languages: 'fr|en' }));
  const games = qids.map((id) => entities[id]).filter((entity) => entity && isGame(entity)).slice(0, SHOWN);
  if (!games.length) return [];
  const wanted = referencedIds(games);
  const labels = wanted.length
    ? (await fetchFrom(LABEL, api({ action: 'wbgetentities', ids: wanted.slice(0, 50).join('|'), props: 'labels', languages: 'fr|en' }))).entities ?? {}
    : {};
  return games.map((entity, index) => candidate(name, confidence - index * 0.01, gameToFields(entity, labels)));
}

/** Jeu dont Wikidata connaît le code-barres (P3962) ; [] sinon. Un UPC est essayé aussi sous sa forme EAN-13. */
export async function lookupByCode(code) {
  const variants = [...new Set([code, code.length === 12 ? `0${code}` : null, code.length === 13 && code.startsWith('0') ? code.slice(1) : null].filter(Boolean))];
  // « ou » de CirrusSearch dans un même mot-clé : haswbstatement:P3962=a|P3962=b (essayé le 2026-12-20 ; « OR » ne marche pas).
  const search = `haswbstatement:${variants.map((value) => `P3962=${value}`).join('|')}`;
  const { query } = await fetchFrom(LABEL, api({ action: 'query', list: 'search', srsearch: search, srlimit: 5 }));
  return candidatesFor((query?.search ?? []).map(({ title }) => title), 0.8);
}

/**
 * Recherche par titre. options.category : catégorie demandée par le Scanner ; une autre que « jeu » n'interroge pas
 * Wikidata (un disque ou un livre n'y gagne rien). Sans catégorie (recherche libre), seuls des jeux reviennent.
 */
export async function search(text, keys, { category = null } = {}) {
  if (category && category !== 'jeu') return [];
  const response = await fetchFrom(LABEL, api({ action: 'wbsearchentities', search: text, language: 'fr', uselang: 'fr', type: 'item', limit: SEARCH_LIMIT }));
  return candidatesFor((response.search ?? []).map(({ id }) => id), 0.6);
}
