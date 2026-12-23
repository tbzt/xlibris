// « Que lire ensuite ? » (S23) : trois volumes tirés de la pile à lire, chacun avec sa raison. Fonctions pures.
//
// Une invitation plutôt qu'une dette (revue UX, U4) : la suite d'une série entamée, le plus ancien de la pile,
// et un volume au hasard. Seuls les volumes possédés, hors musique, au statut « À lire » sont proposés ;
// un emprunt de médiathèque encore chez soi et pas encore lu passe en tête (S29).

import { localDay } from './day.js';
import { activityOfType } from './catalog.js';
import { seriesKey } from './item-edit.js';
import { tomeNumber } from './series.js';
import { daysBetween, dueText, isAtHome } from './borrow.js';

const isMusic = ({ type }) => activityOfType(type) !== 'lecture'; // S27 : à lire seulement (ni disques, ni films, ni jeux)
const STARTED = ['lu', 'en_cours'];

/** Volumes de la pile à lire : possédés, ou empruntés et encore chez soi (S29). */
export const pileOf = (items) => items.filter((item) => (item.possession === 'possede' || isAtHome(item)) && !isMusic(item) && item.lecture?.statut === 'pile');

/** Emprunts chez soi, ni lus ni commencés, le plus tôt à rendre d'abord (S29). */
const borrowedUnread = (items) => items
  .filter((item) => isAtHome(item) && !isMusic(item) && !['lu', 'abandonne', 'en_cours'].includes(item.lecture?.statut))
  .sort((a, b) => (a.emprunt.retour ?? '9999').localeCompare(b.emprunt.retour ?? '9999'));

/** Volumes qu'on peut proposer : la pile et les emprunts pas encore lus. */
export const suggestible = (items) => [...pileOf(items), ...borrowedUnread(items).filter((item) => item.lecture?.statut !== 'pile')];

/**
 * Suites de séries entamées : pour chaque série dont un tome est lu ou en cours, le plus petit tome de la pile
 * qui vient après le dernier tome lu. [{ item, raison }], par date de lecture la plus récente.
 */
export function seriesFollowUps(items) {
  const pile = pileOf(items);
  const result = [];
  const seen = new Set();
  for (const candidate of pile) {
    const key = seriesKey(candidate);
    const number = tomeNumber(candidate.meta.tome);
    if (!key || number == null || seen.has(key)) continue;
    const read = items.filter((item) => seriesKey(item) === key && STARTED.includes(item.lecture?.statut) && tomeNumber(item.meta.tome) != null);
    if (!read.length) continue;
    const last = Math.max(...read.map(({ meta }) => tomeNumber(meta.tome)));
    const next = pile.filter((item) => seriesKey(item) === key && (tomeNumber(item.meta.tome) ?? 0) > last)
      .sort((a, b) => tomeNumber(a.meta.tome) - tomeNumber(b.meta.tome))[0];
    seen.add(key);
    if (!next) continue;
    const lastRead = read.map(({ lecture }) => lecture.fin ?? lecture.debut ?? '').sort().at(-1);
    result.push({ item: next, raison: `Suite de ${next.meta.serie?.trim() || next.meta.gamme} (tome ${last} ${read.some(({ lecture }) => lecture.statut === 'en_cours') ? 'en cours' : 'lu'})`, lastRead });
  }
  return result.sort((a, b) => b.lastRead.localeCompare(a.lastRead)).map(({ item, raison }) => ({ item, raison }));
}

/**
 * Trois propositions au plus, sans doublon : suite de série, plus ancien de la pile (date d'ajout), hasard.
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
  const [borrowed] = borrowedUnread(items);
  if (borrowed) take(borrowed, `Emprunté à « ${borrowed.emprunt.lieu} », ${borrowed.emprunt.retour ? dueText(daysBetween(today, borrowed.emprunt.retour)) : 'à rendre'}`);
  const [followUp] = seriesFollowUps(items);
  if (followUp) take(followUp.item, followUp.raison);
  const oldest = pile.filter((item) => item.dates?.ajout && !taken.has(item.id))
    .sort((a, b) => a.dates.ajout.localeCompare(b.dates.ajout))[0];
  if (oldest) take(oldest, `Le plus ancien de la pile (depuis le ${oldest.dates.ajout.slice(8, 10)}/${oldest.dates.ajout.slice(5, 7)}/${oldest.dates.ajout.slice(0, 4)})`);
  const rest = pile.filter((item) => !taken.has(item.id));
  while (picks.length < 3 && rest.length) {
    const [item] = rest.splice(Math.floor(random() * rest.length), 1);
    take(item, 'Au hasard de la pile');
  }
  return picks;
}
