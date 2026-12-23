// Demandes d'emprunt entre membres d'une bibliothèque (S78). Fonctions pures.
//
// libraries/{bibliothèque}/demandes/{volume}__{compte} : { de, nom, item, titre, mot?, pour?, etat, cree, maj, vu? }. Lue par celui qui
// demande et par ceux qui gèrent la bibliothèque, jamais par les autres membres.
// etat : demande → plus_tard | non | prete ; prete → rend (« je l'ai rendu ») ; le retour confirmé, la demande est effacée.

import { currentLoan } from './item-edit.js';
import { isDay } from './schema.js';

export const WORD_MAX = 300;
const NAME_MAX = 60;
export const REQUEST_STATES = ['demande', 'plus_tard', 'non', 'prete', 'rend'];
export const requestId = (itemId, uid) => `${itemId}__${uid}`;
const clean = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Un volume se demande s'il est possédé et n'existe pas seulement en fichier. */
export const canBeAsked = ({ possession, supports }) => possession === 'possede' && !(supports?.length && supports.every((support) => ['pdf', 'numerique'].includes(support)));

export function newRequest({ uid, nom }, item, { mot = '', pour = '' }, now) {
  if (!canBeAsked(item)) throw new Error('Ce volume ne se prête pas.');
  const day = String(pour ?? '').trim();
  if (day && !isDay(day)) throw new Error('Date illisible.');
  const titre = clean([item.meta.titre, item.meta.tome && `tome ${item.meta.tome}`].filter(Boolean).join(', '), 200);
  return {
    de: uid, nom: clean(nom, NAME_MAX) || 'Un membre', item: item.id, titre, etat: 'demande', cree: now, maj: now,
    ...(clean(mot, WORD_MAX) ? { mot: clean(mot, WORD_MAX) } : {}), ...(day ? { pour: day } : {}),
  };
}

/** Demandes à traiter par ce compte : { nouvelles, rendues, plusTard }, les plus anciennes d'abord. manages(bibliothèque) : gérée par lui. */
export function inbox(requests, uid, manages) {
  const mine = requests.filter(({ de, bibliotheque }) => de !== uid && manages(bibliotheque)).sort((a, b) => (a.cree ?? '').localeCompare(b.cree ?? ''));
  const inState = (etat) => mine.filter((request) => request.etat === etat);
  return { nouvelles: inState('demande'), rendues: inState('rend'), plusTard: inState('plus_tard') };
}

/** Réponses reçues par ce compte et pas encore lues. */
export const answers = (requests, uid) => requests.filter(({ de, etat, vu }) => de === uid && ['prete', 'non'].includes(etat) && !vu);

/**
 * S85 (revue n° 3, F12) : ce qu'on m'a prêté et que je dois rendre, après « Compris » aussi. Le prêt dure tant que je n'ai pas
 * dit l'avoir rendu ; le plus ancien d'abord.
 */
export const borrowedFromFriends = (requests, uid) => requests.filter(({ de, etat }) => de === uid && etat === 'prete')
  .sort((a, b) => (a.maj ?? '').localeCompare(b.maj ?? ''));

/** Ma demande pour ce volume, ou null. */
export const myRequest = (requests, uid, libraryId, itemId) => requests.find((request) => request.de === uid && request.bibliotheque === libraryId && request.item === itemId) ?? null;

/** Où en est ma demande, en une phrase. owner : nom de celui qui prête. */
export function requestText({ etat }, owner, day) {
  return {
    demande: `Demandé à ${owner} le ${day}.`,
    plus_tard: `Demandé à ${owner}, qui répondra plus tard.`,
    non: `${owner} ne peut pas vous le prêter pour l'instant.`,
    prete: `${owner} vous le prête.`,
    rend: `Vous avez dit l'avoir rendu ; ${owner} doit le confirmer.`,
  }[etat] ?? '';
}

/** Prêt accordé : le volume tel qu'il sera enregistré. Déjà prêté : erreur lisible. */
export function assertFree(item) {
  if (currentLoan(item)) throw new Error('Il est déjà prêté : marquez d\'abord son retour, ou répondez plus tard.');
}
