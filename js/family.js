// Fonctions familiales (S15), pures, sans Firestore : wishlist cadeaux, lectures partagées, prêts entre membres.
//
// Réservations : libraries/{lib}/reservations/{itemId} = { par, nom, date }, lisibles par les membres sauf le
//   propriétaire (le destinataire ne voit pas qui lui offre quoi), écrites et retirées par celui qui réserve.
// Lectures partagées (si le membre l'accepte dans les Réglages) : libraries/{lib}/lectures/{uid}__{itemId},
//   copie de sa lecture personnelle, lisible par les membres de la bibliothèque (Bilan familial).

import { expandReadings } from './reading.js';
import { isDay } from './schema.js';

/** Prêt « ancien » au-delà de ce nombre de jours (rappel). */
export const OLD_LOAN_DAYS = 90;

export function newReservation(uid, name, date) {
  return { par: uid, nom: String(name ?? '').trim() || 'Un·e membre', date };
}

/**
 * État de réservation d'un volume de wishlist pour le compte uid :
 * 'owner' (propriétaire : il ne voit rien), 'free', 'mine', 'taken' (par un autre membre).
 */
export function reservationState(library, uid, reservation) {
  if (!library || library.proprietaire === uid) return 'owner';
  if (!reservation) return 'free';
  return reservation.par === uid ? 'mine' : 'taken';
}

/** lecteur : personne sans compte (S61), dont la lecture est partagée par le compte qui la note. */
export const sharedReadingId = (uid, itemId, lecteur = '') => `${uid}__${itemId}${lecteur ? `__${lecteur}` : ''}`;

/** Copie partagée d'une lecture personnelle (readingRecord de libraries.js), ou null s'il n'y a rien à partager. */
export function sharedReading(uid, name, record) {
  if (!record?.lecture) return null;
  const { volume, item, maj, lecteur } = record;
  const { passees = [], ...current } = record.lecture;
  // S60 : le partage porte sur les lectures terminées ; parmi les passées, ni les abandons ni celles sans date n'en font partie.
  const finished = passees.filter(({ statut, fin }) => statut === 'lu' && fin);
  if (!current.statut && !current.debut && !current.fin && !finished.length) return null;
  const lecture = { ...current, ...(finished.length ? { passees: finished } : {}) };
  return { uid, nom: String(name ?? '').trim() || 'Un·e membre', item, lecture, volume: volume ?? {}, maj, ...(lecteur ? { lecteur } : {}) };
}

/**
 * Lectures terminées dans l'année, par membre : [{ uid, nom, lus, pages, titres: [{ titre, tome, fin, bibliotheque }] }],
 * les plus grands lecteurs d'abord. records : [{ uid, nom, lecture, volume, bibliotheque }].
 * Une même lecture vue dans deux bibliothèques n'est comptée qu'une fois.
 */
export function familyYearStats(records, year) {
  const members = new Map();
  const seen = new Set();
  for (const { uid: account, lecteur = '', nom, lecture, volume = {}, bibliotheque, item } of expandReadings(records)) {
    if (lecture?.statut !== 'lu' || !lecture.fin?.startsWith(`${year}-`)) continue;
    const uid = lecteur ? `${account}/${lecteur}` : account; // S61 : une personne sans compte a sa ligne
    const key = `${uid}\u0000${bibliotheque}\u0000${item}\u0000${lecture.fin}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const member = members.get(uid) ?? { uid, nom, lus: 0, pages: 0, titres: [] };
    member.lus += 1;
    member.pages += Number(volume.pages) || 0;
    member.titres.push({ titre: volume.titre ?? '', tome: volume.tome ?? null, fin: lecture.fin, bibliotheque });
    members.set(uid, member);
  }
  return [...members.values()]
    .map((member) => ({ ...member, titres: member.titres.sort((a, b) => a.fin.localeCompare(b.fin)) }))
    .sort((a, b) => b.lus - a.lus || a.nom.localeCompare(b.nom, 'fr'));
}

/** Années où au moins un membre a terminé une lecture, plus l'année en cours, de la plus récente à la plus ancienne. */
export function familyYears(records, currentYear) {
  const years = new Set([currentYear]);
  for (const { lecture } of expandReadings(records)) {
    if (lecture?.statut === 'lu' && isDay(lecture.fin)) years.add(Number(lecture.fin.slice(0, 4)));
  }
  return [...years].sort((a, b) => b - a);
}

/** Nombre de jours entre deux dates AAAA-MM-JJ. */
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

/** « 3 semaines », « 4 mois », « 1 an et 2 mois » : durée d'un prêt, lisible. */
export function loanDuration(from, to) {
  const days = Math.max(0, daysBetween(from, to));
  if (days < 14) return days <= 1 ? (days === 1 ? '1 jour' : 'aujourd\'hui') : `${days} jours`;
  if (days < 60) return `${Math.floor(days / 7)} semaines`;
  const months = Math.floor(days / 30.44);
  if (months < 12) return `${months} mois`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return `${years} an${years > 1 ? 's' : ''}${rest ? ` et ${rest} mois` : ''}`;
}

/** Prêts en cours d'une liste de volumes : [{ item, pret, jours, ancien }], les plus anciens d'abord. */
export function activeLoans(items, today) {
  return items
    .map((item) => ({ item, pret: item.prets?.find(({ rendu }) => !rendu) }))
    .filter(({ pret }) => pret && isDay(pret.depuis))
    .map(({ item, pret }) => {
      const jours = daysBetween(pret.depuis, today);
      return { item, pret, jours, ancien: jours > OLD_LOAN_DAYS };
    })
    .sort((a, b) => b.jours - a.jours);
}

/** Volumes prêtés au compte uid dans d'autres bibliothèques : groups [{ library, items }] → [{ library, item, pret }]. */
export function borrowedBy(groups, uid) {
  return groups.flatMap(({ library, items }) => items
    .map((item) => ({ library, item, pret: item.prets?.find(({ rendu }) => !rendu) }))
    .filter(({ pret }) => pret?.uid === uid));
}

/**
 * Membres de la famille (toutes les bibliothèques accessibles), sans le compte uid : [{ uid, nom, email }].
 * Nom : celui du profil de la bibliothèque ; à défaut le courriel.
 */
/** La bibliothèque a-t-elle d'autres membres que uid ? (S24 : repères « personnel » et « commun » dans la fiche) */
export const sharesLibrary = (library, uid) => Object.keys(library?.membres ?? {}).some((member) => member !== uid);

export function familyMembers(libraries, uid) {
  const members = new Map();
  for (const library of libraries) {
    for (const memberUid of Object.keys(library.membres ?? {})) {
      if (memberUid === uid) continue;
      const profile = library.profils?.[memberUid] ?? {};
      const known = members.get(memberUid);
      if (!known || (!known.nom && profile.nom)) members.set(memberUid, { uid: memberUid, nom: profile.nom ?? '', email: profile.email ?? '' });
    }
  }
  return [...members.values()].sort((a, b) => (a.nom || a.email).localeCompare(b.nom || b.email, 'fr'));
}

/** Nom saisi pour un prêt → membre correspondant (nom ou courriel, casse ignorée), ou null. */
export function memberNamed(members, text) {
  const wanted = String(text ?? '').trim().toLowerCase();
  if (!wanted) return null;
  return members.find(({ nom, email }) => (nom && nom.toLowerCase() === wanted) || (email && email.toLowerCase() === wanted)) ?? null;
}
