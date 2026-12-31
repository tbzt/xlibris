// « Et maintenant ? » : une seule liste (S169). Jusqu'ici, trois expéditions (S108), gardées d'un appareil à l'autre, puis un tirage de trois
// volumes par activité (S88) disaient parfois la même chose deux fois. Désormais : une activité, trois cartes au plus, chacune avec sa raison
// et « Une autre ». Les règles ne changent pas : elles sont dans js/expeditions.js et js/next-read.js. Fonctions pures.

import { tomeText } from './issues.js';
import { candidates, describe, stateOf } from './expeditions.js';
import { NEXT_LABELS, candidatesFor, openActivities, suggestFor } from './next-read.js';
import { localDay } from './day.js';

export const MAX_CARDS = 3;
/** « Compléter » : le tome qui manque ; le reste des expéditions est de la lecture. */
export const NOW_LABELS = { ...NEXT_LABELS, completer: 'Compléter' };
const activityOfTrip = ({ kind }) => (kind === 'tome' ? 'completer' : 'lire');
/** Sortes de js/expeditions.js que cette activité peut proposer. */
export const kindsFor = (activity, kinds) => kinds.filter((kind) => kind === (activity === 'completer' ? 'collection' : 'personnel'));

/** Ce qu'une raison veut dire, en tête de carte. */
const TITLES = { lire: 'À lire', mener: 'À mener', jouer: 'À jouer', ecouter: 'À réécouter', regarder: 'À voir' };
function titleOf(activity, raison) {
  if (raison.startsWith('Emprunté')) return 'À rendre bientôt';
  if (raison.startsWith('Suite de')) return 'La suite';
  if (raison.startsWith('Le plus ancien')) return 'Réveiller un livre';
  return raison.startsWith('Au hasard') ? 'Au hasard' : TITLES[activity];
}
const isLoan = ({ raison }) => raison?.startsWith('Emprunté');

/** Activités qui ont quelque chose à proposer ; trips : expéditions gardées. */
export function activitiesNow(items, trips, today = localDay()) {
  const open = new Set([...openActivities(items, today), ...trips.map(activityOfTrip)]);
  return Object.keys(NOW_LABELS).filter((name) => open.has(name));
}

/** Tirage d'une activité, au plus trois : [{ item, raison }] ; « Compléter » n'en a pas, ses cartes sont toutes des expéditions. */
export const drawFor = (activity, items, random = Math.random, today = localDay()) => (activity === 'completer' ? [] : suggestFor(activity, items, random, today));

/**
 * Les cartes d'une activité, trois au plus : ce qui est à rendre, les expéditions gardées, puis le tirage. Un volume n'est montré qu'une fois.
 * options : { totals, kinds, today }. → [{ cle, titre, phrase, cible: { item } | { serie }, type, state, trip?: rang, pick?: identifiant }]
 */
export function cardsNow(activity, items, { trips = [], picks = [], options = {} }) {
  const drawn = picks.map(({ item, raison }) => ({
    cle: `volume:${item.id}`, titre: titleOf(activity, raison), type: item.type, state: 'ouverte', cible: { item: item.id }, pick: item.id, loan: isLoan({ raison }),
    phrase: `« ${item.meta.titre} »${tomeText(item.meta, item.type) ? `, ${tomeText(item.meta, item.type)}` : ''}. ${raison}.`,
  }));
  const kept = trips.flatMap((trip, index) => {
    const state = activityOfTrip(trip) === activity ? stateOf(trip, items, options) : null;
    return state ? [{ cle: `${trip.kind}:${trip.cle}`, trip: index, state, ...describe(trip, items, { totals: options.totals, state }) }] : [];
  });
  const seen = new Set();
  return [...drawn.filter(({ loan }) => loan), ...kept, ...drawn.filter(({ loan }) => !loan)]
    .filter(({ cible, cle }) => { const key = cible.item ?? cle; return !seen.has(key) && seen.add(key); }).slice(0, MAX_CARDS);
}

/** Volumes qui pourraient remplacer une carte du tirage : ni montrés, ni déjà passés pendant cette visite. */
const others = (activity, items, cards, passed, today) => {
  if (activity === 'completer') return [];
  const shown = new Set(cards.map(({ cible }) => cible.item));
  return candidatesFor(activity, items, today).filter(({ item }) => !shown.has(item.id) && !passed.has(item.id));
};
/** « Une autre » a-t-il lieu d'être sur cette carte ? */
export function canSwap(card, activity, items, { cards, trips, options, today = localDay() }) {
  if (card.pick) return others(activity, items, cards, new Set([card.pick]), today).length > 0;
  const kept = new Set(trips.map(({ kind, cle }) => `${kind}:${cle}`));
  return Object.values(candidates(items, { ...options, kinds: kindsFor(activity, options.kinds) })).flat().some(({ kind, cle }) => !kept.has(`${kind}:${cle}`));
}

/**
 * « Une autre », pour une carte du tirage : une seule change, à sa place. passed : volumes écartés pendant la visite ; épuisés, ils reviennent.
 * → { picks, passed }
 */
export function swapPick(id, activity, items, { picks, cards, passed = new Set(), random = Math.random, today = localDay() }) {
  const gone = new Set([...passed, id]);
  let pool = others(activity, items, cards, gone, today);
  let next = gone;
  if (!pool.length) {
    next = new Set([id]);
    pool = others(activity, items, cards, next, today);
  }
  if (!pool.length) return { picks, passed };
  const at = Math.floor(random() * pool.length);
  const { item, raison } = pool[at];
  const pick = { item, raison: pool.length > 1 && !raison.startsWith('Au hasard') ? `${raison} ; tiré au hasard` : raison };
  return { picks: [...picks.filter((one) => one.item.id !== item.id).map((one) => (one.item.id === id ? pick : one))], passed: next };
}
