// Quand un volume est arrivé (S141, docs/brief-recit.md § 4). Fonctions pures.
//
// manuel.arrivee : aussi précise que ce qu'on sait, 'AAAA', 'AAAA-MM' ou 'AAAA-MM-JJ'. Un jour quand le volume vient d'arriver
// (choix de l'écran Ajouter), une année ou un mois pour un souvenir (« vers 2008 »). dateAchat reste un jour exact, celui d'un achat.
//
// dates.ajout date la saisie, jamais l'arrivée. Elle donne seulement une borne : « là depuis au moins ». dates.possede : jour où un
// volume souhaité, attendu ou emprunté est devenu possédé ; sans lui, la borne serait fausse pour un ancien souhait.

import { localDay } from './day.js';

const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
/** Un vrai jour : le 31 février se lit comme un 3 mars, il est donc refusé. */
export const isFullDay = (value) => typeof value === 'string' && DAY.test(value) && new Date(`${value}T12:00:00Z`).getUTCDate() === Number(value.slice(8));
export const isArrival = (value) => typeof value === 'string' && (/^\d{4}$/.test(value) || /^\d{4}-(0[1-9]|1[0-2])$/.test(value) || isFullDay(value));

/** « 2008 », « mars 2008 », « 03/2008 », « 12/03/2008 » → valeur de manuel.arrivee ; null si vide. Lève une erreur lisible. */
export function parseArrival(text, today) {
  const value = String(text ?? '').trim().toLowerCase();
  if (!value) return null;
  const two = (number) => String(number).padStart(2, '0');
  const numbers = value.match(/^(?:(?:(\d{1,2})[/.-])?(\d{1,2})[/.-])?(\d{4})$/);
  const words = value.match(/^(?:(\d{1,2})(?:er)?\s+)?(\p{L}+\.?)\s+(\d{4})$/u);
  let found = isArrival(value) ? value : null;
  if (!found && numbers) found = [numbers[3], numbers[2] && two(numbers[2]), numbers[1] && two(numbers[1])].filter(Boolean).join('-');
  if (!found && words) {
    const plain = (name) => name.normalize('NFD').replace(/[̀-ͯ.]/g, '');
    const names = Array.from({ length: 12 }, (_, month) => plain(new Date(2000, month, 1).toLocaleDateString('fr', { month: 'long' })));
    const month = plain(words[2]).length > 2 ? names.findIndex((name) => name.startsWith(plain(words[2]))) + 1 : 0;
    if (month) found = [words[3], two(month), words[1] && two(words[1])].filter(Boolean).join('-');
  }
  if (!isArrival(found)) throw new Error('Date illisible : une année (2008), un mois (mars 2008) ou un jour (12/03/2008).');
  if (today && found > today.slice(0, found.length)) throw new Error('Cette date n\'est pas encore passée.');
  return found;
}

/** Le jour qui tient lieu de cette date dans un calcul : le milieu du mois, le milieu de l'année. */
export const middleOf = (value) => (value.length === 4 ? `${value}-07-01` : value.length === 7 ? `${value}-15` : value);

/** « vers 2008 », « en mars 2008 », « le 12 mars 2008 ». */
export function arrivalText(value) {
  if (value.length === 4) return `vers ${value}`;
  const date = new Date(`${middleOf(value)}T12:00:00`);
  if (value.length === 7) return `en ${date.toLocaleDateString('fr', { month: 'long', year: 'numeric' })}`;
  return `le ${date.toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')}`;
}

/** Date d'arrivée connue : { date, source: 'commande' | 'achat' | 'main' | 'dite' }, ou null. Plusieurs mains : la plus récente, celle qui vous l'a donné. */
export function arrivalOf(item) {
  if (isFullDay(item.commande?.recu)) return { date: item.commande.recu, source: 'commande' };
  if (isFullDay(item.manuel?.dateAchat)) return { date: item.manuel.dateAchat, source: 'achat' };
  const hand = (item.mains ?? []).map(({ date }) => date).filter(isFullDay).sort().at(-1);
  if (hand) return { date: hand, source: 'main' };
  return isArrival(item.manuel?.arrivee) ? { date: item.manuel.arrivee, source: 'dite' } : null;
}

/**
 * Premier jour où dates.possede est noté. Un volume sans ce jour était déjà possédé ce jour-là, ou a été saisi possédé depuis : la borne
 * reste vraie dans les deux cas, même pour un souhait devenu possédé avant.
 */
export const TRACKED_SINCE = '2026-12-28';

/** Jour depuis lequel un volume possédé est sûrement là, faute d'arrivée connue ; null s'il n'est pas possédé. */
export function presentSince(item) {
  if (item.possession !== 'possede') return null;
  if (isFullDay(item.dates?.possede)) return item.dates.possede;
  const added = localDay(item.dates?.ajout ?? '');
  if (!isFullDay(added)) return null;
  return added > TRACKED_SINCE ? added : TRACKED_SINCE;
}

/** Dates d'un volume qui vient de devenir possédé : le jour s'y ajoute. */
export const withPossessionDay = (before, after, dates, today) => (before && before.possession !== 'possede' && after.possession === 'possede'
  ? { ...dates, possede: today } : dates);

/** « Vient d'arriver » : le jour s'écrit pour un volume possédé qui n'a pas déjà sa date. */
export function arrivedOn(item, day) {
  if (!day || item.possession !== 'possede' || arrivalOf(item)) return item;
  return { ...item, manuel: { ...item.manuel, arrivee: day } };
}

/** Jour d'arrivée d'une entrée de la file : celui du scan, pas celui où la file est traitée. null : « Déjà sur l'étagère ». */
export const entryArrival = (entry) => (entry?.arrive === true ? localDay(entry.ajoute) || null : null);
