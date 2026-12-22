// Emprunts à une médiathèque (S29) : un volume emprunté n'est pas possédé, mais il compte dans les lectures.
// possession: 'emprunte' ; emprunt: { lieu, depuis, retour (date prévue), rendu } — section commune du volume.
// « Chez moi » : emprunté, pas encore rendu. « Lu sur place » : emprunté et rendu le même jour, statut Lu.

import { isMusicType } from './catalog.js';
import { setReadingStatus } from './reading.js';
import { normalize } from './search.js';

export const BORROW_DAYS = 21; // durée de prêt courante des médiathèques (trois semaines)
export const DEFAULT_LENDER = 'Médiathèque';
export const DUE_SOON_DAYS = 3; // rappel quelques jours avant la date de retour

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (value) => typeof value === 'string' && DAY.test(value) && !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

/** date + n jours, au format AAAA-MM-JJ. */
export function addDays(date, days) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** Jours de a à b (b − a), dates AAAA-MM-JJ. */
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);

/** Erreurs de la section emprunt (pour validateItem). */
export function borrowErrors(emprunt) {
  if (emprunt == null) return [];
  if (typeof emprunt !== 'object' || Array.isArray(emprunt)) return ['emprunt invalide'];
  const errors = [];
  if (typeof emprunt.lieu !== 'string' || !emprunt.lieu.trim()) errors.push('emprunt : lieu attendu');
  for (const field of ['depuis', 'retour', 'rendu']) {
    if (emprunt[field] != null && !isDay(emprunt[field])) errors.push(`emprunt : date « ${field} » illisible`);
  }
  if (isDay(emprunt.depuis) && isDay(emprunt.retour) && emprunt.retour < emprunt.depuis) errors.push('emprunt : retour avant le début');
  if (isDay(emprunt.depuis) && isDay(emprunt.rendu) && emprunt.rendu < emprunt.depuis) errors.push('emprunt : rendu avant le début');
  return errors;
}

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

/** Emprunts passés, avec celui qui se termine (S60) : { emprunts } ou {} ; rendu à cette date s'il ne l'était pas. */
export function closeBorrow({ emprunt, emprunts = [] }, date) {
  if (!emprunt?.lieu) return emprunts.length ? { emprunts } : {};
  const { lieu, depuis = null, rendu } = emprunt;
  return { emprunts: [...emprunts, { lieu, depuis, rendu: rendu ?? (depuis && depuis > date ? depuis : date) }] };
}

/**
 * Volume emprunté (chez moi) : lieu, depuis (par défaut aujourd'hui), retour (par défaut trois semaines après).
 * Le souhait d'une wishlist n'a plus d'objet ; un emprunt antérieur rejoint les emprunts passés (S60). Lève une erreur lisible.
 */
export function borrow(item, { lieu = DEFAULT_LENDER, depuis, retour } = {}, today) {
  const start = depuis || today;
  const emprunt = { lieu: clean(lieu) || DEFAULT_LENDER, depuis: start, retour: retour || addDays(start, BORROW_DAYS), rendu: null };
  const errors = borrowErrors(emprunt);
  if (errors.length) throw new Error(`${errors[0].charAt(0).toUpperCase()}${errors[0].slice(1)}.`);
  const { souhait, commande, ...rest } = item;
  return { ...rest, ...closeBorrow(item, today), possession: 'emprunte', emprunt };
}

/** Lu sur place (ou emprunté puis rendu) : emprunt rendu le jour même, statut Lu (Vu, Joué) sauf pour un disque. */
export function readOnSite(item, { lieu = DEFAULT_LENDER } = {}, today) {
  const borrowed = borrow(item, { lieu, depuis: today, retour: today }, today);
  const returned = { ...borrowed, emprunt: { ...borrowed.emprunt, rendu: today } };
  return isMusicType(item.type) ? returned : setReadingStatus(returned, 'lu', today, { dated: true });
}

/** Rendu à la médiathèque ce jour-là ; le volume reste dans la collection (historique des lectures). */
export function giveBackBorrowed(item, date) {
  if (item.possession !== 'emprunte' || !item.emprunt) throw new Error('Ce volume n\'est pas emprunté.');
  if (item.emprunt.rendu) return item;
  return { ...item, emprunt: { ...item.emprunt, rendu: date < item.emprunt.depuis ? item.emprunt.depuis : date } };
}

/** Prolongé : nouvelle date de retour, trois semaines après l'ancienne (ou après aujourd'hui si elle est passée). */
export function extendBorrow(item, today, days = BORROW_DAYS) {
  if (!isAtHome(item)) throw new Error('Ce volume n\'est pas chez vous.');
  const from = item.emprunt.retour && item.emprunt.retour > today ? item.emprunt.retour : today;
  return { ...item, emprunt: { ...item.emprunt, retour: addDays(from, days) } };
}

/** Emprunté et pas encore rendu. */
export const isAtHome = (item) => item.possession === 'emprunte' && Boolean(item.emprunt) && !item.emprunt.rendu;

/**
 * Emprunts à rendre bientôt ou en retard, du plus urgent au moins urgent : [{ item, retour, jours }]
 * (jours : jours restants ; négatif en retard). within : délai du rappel.
 */
export function dueBorrows(items, today, within = DUE_SOON_DAYS) {
  return items.filter((item) => isAtHome(item) && item.emprunt.retour)
    .map((item) => ({ item, retour: item.emprunt.retour, jours: daysBetween(today, item.emprunt.retour) }))
    .filter(({ jours }) => jours <= within)
    .sort((a, b) => a.jours - b.jours);
}

/** « aujourd'hui », « demain », « dans 3 jours », « en retard de 2 jours ». */
export function dueText(jours) {
  if (jours === 0) return 'à rendre aujourd\'hui';
  if (jours === 1) return 'à rendre demain';
  if (jours > 1) return `à rendre dans ${jours} jours`;
  return `en retard de ${-jours} jour${jours < -1 ? 's' : ''}`;
}

/** Médiathèques déjà utilisées, la plus récente d'abord, puis « Médiathèque » si elle n'y est pas. */
export function knownLenders(items) {
  const borrowed = items.filter(({ emprunt }) => emprunt?.lieu)
    .sort((a, b) => (b.emprunt.depuis ?? '').localeCompare(a.emprunt.depuis ?? ''));
  const names = new Map(); // ordre gardé : la plus récente d'abord
  for (const lieu of [...borrowed.map(({ emprunt }) => clean(emprunt.lieu)), DEFAULT_LENDER]) {
    if (lieu && !names.has(normalize(lieu))) names.set(normalize(lieu), lieu);
  }
  return [...names.values()];
}
