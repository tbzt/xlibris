// Réservation de la recherche de fond entre appareils (S130). Fonctions pures ; l'écriture est dans js/store.js (claimSearch).
//
// navigator.locks ne départage que les onglets d'un navigateur : deux appareils ouverts interrogeaient les catalogues pour les mêmes volumes.
// Un seul cherche désormais, pour une bibliothèque et un compte. Il tient une réservation courte, qu'il renouvelle ; fermé ou perdu, un autre
// la reprend. Reprendre à tort est sans danger : une même réponse écrite deux fois donne la même fiche.

/** Durée d'une réservation, et rythme du renouvellement. */
export const LEASE_MS = 2 * 60 * 1000;
export const RENEW_MS = 45 * 1000;

/**
 * La réservation d'un autre tient-elle encore ? held : { par, jusqua (ms), tour } lue au serveur ; seen : la même vue plus tôt par cet
 * appareil, { tour, le (ms) }. Deux horloges ne s'accordent pas toujours : une réservation dont le tour n'a pas changé depuis LEASE_MS à
 * l'horloge d'ici est finie, quoi qu'en dise sa date.
 */
export function isHeld(held, device, time, seen = null) {
  if (!held?.par || held.par === device) return false;
  if (!(held.jusqua > time)) return false;
  return !(seen && seen.par === held.par && seen.tour === held.tour && time - seen.le >= LEASE_MS);
}

/** La réservation à écrire, ou null si un autre la tient. */
export const claim = (held, device, time, seen) => (isHeld(held, device, time, seen) ? null : { par: device, jusqua: time + LEASE_MS, tour: (held?.tour ?? 0) + 1 });
