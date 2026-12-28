// Où j'en suis dans un livre (S75) : la page, et un passage ou une pensée si l'on veut. Facultatif : rien n'est demandé, compté
// ni rappelé. Fonctions pures.
//
// suivi : { page | pourcent, le, notes: [{ date, page | pourcent, texte }] }, à part de la lecture : personnel, gardé dans
// users/{uid}/lectures, il ne suit pas les lectures partagées en famille. La place s'efface une fois le livre lu, les notes restent.

import { activityOfType } from './catalog.js';
import { fieldState } from './evidence.js';
import { isDay } from './schema.js';

export const THOUGHT_MAX = 1000;

/** Suivi proposé : un livre (BD, jeu de rôle…) en cours. */
export const canTrack = ({ type, lecture }) => activityOfType(type) === 'lecture' && lecture?.statut === 'en_cours';
/** Un livre audio ou numérique n'a pas de vraies pages : on y note un pourcentage. */
export const inPercent = ({ supports }) => Boolean(supports?.length) && supports.every((support) => ['audio', 'numerique'].includes(support));
export const thoughtsOf = ({ suivi }) => suivi?.notes ?? [];
export const hasProgress = (suivi) => Boolean(suivi && (suivi.page || suivi.pourcent || suivi.notes?.length));

/** Note une place, un passage, ou les deux. place : nombre écrit, facultatif si texte est rempli. */
export function noteProgress(item, { place = '', texte = '' }, date) {
  const written = String(place).trim();
  const thought = String(texte).trim().slice(0, THOUGHT_MAX);
  if (!written && !thought) throw new Error(inPercent(item) ? 'Indiquez un pourcentage, ou un passage.' : 'Indiquez une page, ou un passage.');
  const number = Number(written);
  const percent = inPercent(item);
  if (written && !(Number.isInteger(number) && number >= 1 && number <= (percent ? 100 : 20000))) {
    throw new Error(percent ? 'Un pourcentage va de 1 à 100.' : 'Un numéro de page est un nombre entier.');
  }
  const { page, pourcent, le, notes = [] } = item.suivi ?? {};
  const spot = written ? { [percent ? 'pourcent' : 'page']: number } : {};
  const kept = written ? { ...spot, le: date } : { ...(page ? { page } : {}), ...(pourcent ? { pourcent } : {}), ...(le ? { le } : {}) };
  const all = thought ? [...notes, { date, ...spot, texte: thought }] : notes;
  return { ...item, suivi: { ...kept, ...(all.length ? { notes: all } : {}) } };
}

const withSuivi = (item, suivi) => {
  const { suivi: ignored, ...rest } = item;
  return hasProgress(suivi) ? { ...rest, suivi } : rest;
};
/** Oublie la place ; les passages notés restent. */
export const forgetPlace = (item) => (item.suivi ? withSuivi(item, thoughtsOf(item).length ? { notes: thoughtsOf(item) } : null) : item);
export function removeThought(item, index) {
  const { notes = [], ...place } = item.suivi ?? {};
  const left = notes.filter((_, rank) => rank !== index);
  return withSuivi(item, left.length ? { ...place, notes: left } : place);
}

/** « page 212 », « 41 % », ou ''. */
export const spotText = ({ page, pourcent } = {}) => (page ? `page ${page.toLocaleString('fr')}` : pourcent ? `${pourcent} %` : '');

/** { texte: « page 212 sur 518 », part: 0.41 | null } pour un livre en cours, ou null si rien n'est noté. */
export function progressOf(item) {
  const spot = canTrack(item) ? spotText(item.suivi) : '';
  if (!spot) return null;
  const { page, pourcent } = item.suivi;
  const { pages } = item.meta;
  if (!page) return { texte: spot, part: pourcent / 100 };
  // Une autre édition peut compter moins de pages que la place notée : pas de total, plutôt qu'un total faux.
  return pages && page <= pages ? { texte: `${spot} sur ${pages.toLocaleString('fr')}`, part: page / pages } : { texte: spot, part: null };
}

export function progressErrors(suivi) {
  if (suivi == null) return [];
  const spot = ({ page, pourcent }) => [page, pourcent].every((value) => value == null || (Number.isInteger(value) && value > 0));
  const valid = typeof suivi === 'object' && !Array.isArray(suivi) && spot(suivi) && (suivi.le == null || isDay(suivi.le))
    && (suivi.notes == null || (Array.isArray(suivi.notes) && suivi.notes.every((note) => note && isDay(note.date) && typeof note.texte === 'string' && spot(note))));
  return valid ? [] : ['suivi de lecture invalide'];
}

/**
 * Le ruban (S109) : un curseur le long de la tranche pour la page lue, d'un livre en cours dont le nombre de pages est sûr.
 * → { max, value | null, marks: [page] } ou null : livre audio ou numérique (un pourcentage), pages inconnues ou déduites,
 * ou page notée au-delà du total (une autre édition : pas de ruban plutôt qu'un ruban faux).
 */
export function ribbonOf(item) {
  if (!canTrack(item) || inPercent(item)) return null;
  const pages = item.meta?.pages;
  if (!Number.isInteger(pages) || pages < 2 || fieldState(item, 'pages') === 'deduit') return null;
  const page = item.suivi?.page ?? null;
  if (page != null && page > pages) return null;
  const marks = [...new Set(thoughtsOf(item).map((note) => note.page).filter((at) => Number.isInteger(at) && at >= 1 && at <= pages))].sort((a, b) => a - b);
  return { max: pages, value: page, marks };
}

/** Ce que dit le ruban : « page 212 sur 518 », ou « Pas encore de signet ». */
export const ribbonText = (page, max) => (page ? `page ${page.toLocaleString('fr')} sur ${max.toLocaleString('fr')}` : 'Pas encore de signet');
