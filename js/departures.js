// Les départs (S143, docs/brief-recit.md § 5) : un volume donné, vendu ou perdu quitte la bibliothèque sans que son histoire disparaisse.
// Un document par départ (users/{uid}/departs/{id}) : deux appareils hors ligne n'en effacent aucun. Souvenir personnel, même en
// bibliothèque partagée. Fonctions pures. js/threads.js, departedVolume : le volume tel qu'il était.
//
// { bibliotheque, volume, le, comment: 'donne' | 'vendu' | 'perdu', a, fiche, lectures: [documents de lecture, un par personne] }

import { isFullDay } from './arrival.js';
import { splitItem } from './libraries.js';

export const DEPARTURE_WAYS = { donne: 'Donné', vendu: 'Vendu', perdu: 'Perdu' };
export const RECIPIENT_MAX = 80;
const FIELDS = ['type', 'supports', 'mains', 'vignette', 'prets', 'emprunts', 'commande'];
const META = ['titre', 'tome', 'serie', 'gamme', 'auteurs', 'genre', 'pages', 'editeur', 'annee', 'couvertureUrl'];
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const pick = (object, fields) => Object.fromEntries(fields.filter((field) => object?.[field] != null).map((field) => [field, object[field]]));

/** Le souvenir d'un volume qui part ; lève une erreur lisible. lectures : documents de lecture de chaque personne. */
export function newDeparture(item, { comment, a = '', le }, { bibliotheque, lectures = [], today }) {
  if (!Object.hasOwn(DEPARTURE_WAYS, comment)) throw new Error('Dites s\'il a été donné, vendu ou perdu.');
  if (!isFullDay(le)) throw new Error('Indiquez le jour du départ.');
  if (today && le > today) throw new Error('Ce jour n\'est pas encore passé.');
  const { shared } = splitItem(item);
  const to = String(a).replace(/\s+/g, ' ').trim().slice(0, RECIPIENT_MAX);
  const jdr = item.type === 'jdr' ? { jdr: {} } : {};
  return {
    bibliotheque, volume: item.id, le, comment, ...(to && comment !== 'perdu' ? { a: to } : {}),
    fiche: { ...pick(shared, FIELDS), ...jdr, meta: pick(shared.meta, META), manuel: pick(shared.manuel, ['dateAchat', 'arrivee']), dates: pick(shared.dates, ['ajout', 'possede']) },
    lectures,
  };
}

/** Un départ lisible (sauvegarde, document reçu). */
export const isDeparture = (value) => isObject(value) && typeof value.volume === 'string' && isFullDay(value.le) && Object.hasOwn(DEPARTURE_WAYS, value.comment)
  && isObject(value.fiche) && typeof value.fiche.type === 'string' && typeof value.fiche.meta?.titre === 'string'
  && (value.a == null || typeof value.a === 'string') && (value.lectures == null || (Array.isArray(value.lectures) && value.lectures.every(isObject)));

/** Lectures des volumes partis : elles restent dans les comptes des années passées. */
export const departedReadings = (departures) => departures.flatMap(({ lectures = [] }) => lectures);
