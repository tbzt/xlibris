// « Et maintenant ? » (S23 « Que lire ensuite ? », étendu en S88) : trois volumes au plus par activité, chacun avec sa raison.
// Fonctions pures.
//
// Une invitation plutôt qu'une dette (revue UX, U4). Chaque raison vient d'un champ de la fiche et peut y être vérifiée : ni
// score, ni ressemblance, ni note prise en compte sans le dire ; le hasard s'annonce. Un fait absent se dit « aucune écoute
// notée », jamais « jamais écouté ». Un volume prêté n'est pas proposé ; un emprunt encore chez soi passe en tête (S29).

import { localDay } from './day.js';
import { activityOfType } from './catalog.js';
import { currentLoan, seriesKey } from './item-edit.js';
import { durationText, playersText } from './games.js';
import { isMagazine } from './issues.js';
import { tomeNumber } from './series.js';
import { daysBetween, dueText, isAtHome } from './borrow.js';
import { listenedRecently, listeningDays } from './reading.js';

const isReading = ({ type }) => activityOfType(type) === 'lecture'; // S27 : ni disques, ni films, ni jeux
const STARTED = ['lu', 'en_cours'];
const RECENT_DAYS = 30; // un jeu ressorti il y a moins longtemps n'a pas besoin d'être rappelé
const TOUCHED = ['lu', 'abandonne', 'en_cours'];

/** Sous la main : possédé et pas prêté, ou emprunté et encore chez soi. */
const available = (item) => (item.possession === 'possede' && !currentLoan(item)) || isAtHome(item);

/** Volumes de la pile à lire : possédés, ou empruntés et encore chez soi (S29). */
export const pileOf = (items) => items.filter((item) => isReading(item) && item.lecture?.statut === 'pile' && available(item));

/** Emprunts chez soi, ni lus ni commencés, le plus tôt à rendre d'abord (S29). */
const untouchedLoans = (items, today) => items.filter((item) => isAtHome(item) && !TOUCHED.includes(item.lecture?.statut))
  .sort((a, b) => (a.emprunt.retour ?? '9999').localeCompare(b.emprunt.retour ?? '9999'))
  .map((item) => ({ item, raison: `Emprunté à « ${item.emprunt.lieu} », ${item.emprunt.retour ? dueText(daysBetween(today, item.emprunt.retour)) : 'à rendre'}` }));

/**
 * Suites de séries entamées : pour chaque série dont un tome est lu ou en cours, le plus petit tome qui vient après le dernier
 * lu, dans la pile de préférence, sinon parmi les tomes possédés sans statut (S88). [{ item, raison }], par date de lecture la
 * plus récente.
 */
export function seriesFollowUps(items) {
  const series = new Map();
  for (const item of items) {
    const key = isReading(item) && !isMagazine(item) && tomeNumber(item.meta.tome) != null && seriesKey(item);
    if (key) series.set(key, [...(series.get(key) ?? []), item]);
  }
  const result = [];
  for (const tomes of series.values()) {
    const read = tomes.filter(({ lecture }) => STARTED.includes(lecture?.statut));
    if (!read.length) continue;
    const last = Math.max(...read.map(({ meta }) => tomeNumber(meta.tome)));
    const after = tomes.filter((item) => tomeNumber(item.meta.tome) > last && available(item))
      .sort((a, b) => tomeNumber(a.meta.tome) - tomeNumber(b.meta.tome));
    const next = after.find(({ lecture }) => lecture?.statut === 'pile') ?? after.find(({ lecture }) => !lecture?.statut);
    if (!next) continue;
    const lastRead = read.map(({ lecture }) => lecture.fin ?? lecture.debut ?? '').sort().at(-1);
    result.push({ item: next, raison: `Suite de ${next.meta.serie?.trim() || next.meta.gamme} (tome ${last} ${read.some(({ lecture }) => lecture.statut === 'en_cours') ? 'en cours' : 'lu'})`, lastRead });
  }
  return result.sort((a, b) => b.lastRead.localeCompare(a.lastRead)).map(({ item, raison }) => ({ item, raison }));
}

const byAdded = (a, b) => (a.dates?.ajout ?? '9999').localeCompare(b.dates?.ajout ?? '9999');
const dayText = (day) => day.split('-').reverse().join('/');
const because = (raison) => (item) => ({ item, raison });

/** JdR marqués « À mener », puis les scénarios ni menés ni joués d'une gamme où l'on a déjà mené. */
function toRun(items) {
  const books = items.filter((item) => item.type === 'jdr' && available(item));
  const has = (item, state) => item.jdr?.etats?.includes(state) ?? false;
  const range = (item) => item.meta.gamme?.trim().toLowerCase();
  const run = new Map();
  for (const item of items) if (item.type === 'jdr' && range(item) && has(item, 'mene') && !run.has(range(item))) run.set(range(item), item);
  return [
    ...books.filter((item) => has(item, 'a_mener')).sort(byAdded).map(because('Marqué « À mener »')),
    ...books.filter((item) => /sc[ée]nario|campagne/i.test(item.meta.typeOuvrage ?? '') && !['a_mener', 'mene', 'joue'].some((state) => has(item, state)) && run.has(range(item)))
      .sort(byAdded).map((item) => ({ item, raison: `Même gamme que « ${run.get(range(item)).meta.titre} », mené` })),
  ];
}

/** Jeux « À jouer », puis ceux dont la dernière partie datée est la plus ancienne, passé trente jours ; joueurs et durée rappelés. */
function toPlay(items, today) {
  const games = items.filter((item) => activityOfType(item.type) === 'jeu' && available(item));
  const facts = ({ meta }) => [playersText(meta), durationText(meta)].filter(Boolean).map((fact) => ` · ${fact}`).join('');
  return [
    ...games.filter(({ lecture }) => lecture?.statut === 'pile').sort(byAdded).map((item) => ({ item, raison: `Marqué « À jouer »${facts(item)}` })),
    ...games.filter(({ type, lecture }) => type === 'jeu' && lecture?.statut === 'lu' && lecture.fin && daysBetween(lecture.fin, today) > RECENT_DAYS).sort((a, b) => a.lecture.fin.localeCompare(b.lecture.fin))
      .map((item) => ({ item, raison: `Dernière partie le ${dayText(item.lecture.fin)}${facts(item)}` })),
  ];
}

/** Disques préférés, le moins récemment écouté d'abord, puis ceux sans écoute notée ; pas ceux des trente derniers jours. */
function toHear(items, today) {
  const loved = items.filter((item) => activityOfType(item.type) === 'ecoute' && available(item) && item.ecoute?.prefere && !listenedRecently(item, today));
  const dated = loved.filter((item) => listeningDays(item).length).sort((a, b) => listeningDays(a)[0].localeCompare(listeningDays(b)[0]));
  return [
    ...dated.map((item) => ({ item, raison: `Préféré, dernière écoute le ${dayText(listeningDays(item)[0])}` })),
    ...loved.filter((item) => !listeningDays(item).length).sort(byAdded).map(because('Préféré, aucune écoute notée')),
  ];
}

const toWatch = (items) => items.filter((item) => activityOfType(item.type) === 'film' && available(item) && item.lecture?.statut === 'pile')
  .sort(byAdded).map(because('Marqué « À voir »'));

/** Activités, dans l'ordre d'affichage. */
export const NEXT_LABELS = { lire: 'Lire', mener: 'Mener', jouer: 'Jouer', ecouter: 'Écouter', regarder: 'Regarder' };
const LOANS_OF = { lire: 'lecture', jouer: 'jeu', ecouter: 'ecoute', regarder: 'film' };
const RULES = {
  lire: (items) => [...seriesFollowUps(items), ...pileOf(items).map(because('Au hasard de la pile'))],
  mener: toRun, jouer: toPlay, ecouter: toHear, regarder: toWatch,
};

const once = (picks) => {
  const seen = new Set();
  return picks.filter(({ item }) => !seen.has(item.id) && seen.add(item.id));
};

/** Volumes qu'on peut proposer pour une activité, dans l'ordre des règles, chacun avec sa première raison : [{ item, raison }]. */
export function candidatesFor(activity, items, today = localDay()) {
  const loans = LOANS_OF[activity]
    ? untouchedLoans(items.filter((item) => activityOfType(item.type) === LOANS_OF[activity] && !listeningDays(item).length), today) : [];
  return once([...loans, ...RULES[activity](items, today)]);
}

/** Activités qui ont quelque chose à proposer. */
export const openActivities = (items, today = localDay()) => Object.keys(NEXT_LABELS).filter((activity) => candidatesFor(activity, items, today).length);

/** Trois propositions au plus pour une activité. Au-delà de trois candidats, la dernière est tirée au hasard, et le dit. */
export function suggestFor(activity, items, random = Math.random, today = localDay()) {
  if (activity === 'lire') return suggestNext(items, random, today);
  const all = candidatesFor(activity, items, today);
  if (all.length <= 3) return all;
  const { item, raison } = all[2 + Math.floor(random() * (all.length - 2))];
  return [...all.slice(0, 2), { item, raison: `${raison} ; tiré au hasard` }];
}

/**
 * À lire, trois propositions au plus, sans doublon : emprunt, suite de série, plus ancien de la pile (date d'ajout), hasard.
 * random() → [0, 1[ : injecté pour les tests ; « Autre tirage » ne change que la part du hasard.
 */
export function suggestNext(items, random = Math.random, today = localDay()) {
  const pile = pileOf(items);
  const picks = [];
  const taken = new Set();
  const take = (item, raison) => {
    if (!item || taken.has(item.id)) return;
    taken.add(item.id);
    picks.push({ item, raison });
  };
  // Un emprunt se rend : il passe en premier, avec sa date de retour (S29).
  const [borrowed] = untouchedLoans(items.filter(isReading), today);
  if (borrowed) take(borrowed.item, borrowed.raison);
  const [followUp, ...others] = seriesFollowUps(items);
  if (followUp) take(followUp.item, followUp.raison);
  const oldest = pile.filter((item) => item.dates?.ajout && !taken.has(item.id))
    .sort((a, b) => isMagazine(a) - isMagazine(b) || a.dates.ajout.localeCompare(b.dates.ajout))[0];
  if (oldest) take(oldest, `Le plus ancien de la pile (depuis le ${oldest.dates.ajout.slice(8, 10)}/${oldest.dates.ajout.slice(5, 7)}/${oldest.dates.ajout.slice(0, 4)})`);
  const rest = pile.filter((item) => !taken.has(item.id));
  // S170 : une pile de magazines ne cache pas le reste ; un seul à la fois, tant qu'il y a autre chose.
  while (picks.length < 3 && rest.length) {
    const others = picks.some(({ item }) => isMagazine(item)) ? rest.filter((item) => !isMagazine(item)) : rest;
    const from = others.length ? others : rest;
    const [item] = rest.splice(rest.indexOf(from[Math.floor(random() * from.length)]), 1);
    take(item, 'Au hasard de la pile');
  }
  // Pile épuisée : les suites des autres séries entamées (S88).
  for (const { item, raison } of others) if (picks.length < 3) take(item, raison);
  return picks;
}
