// Lecture, états JdR, wishlist et bilan annuel. Fonctions pures.

import { RPG_STATE_LABELS } from './schema.js';

export const isMusic = ({ type }) => type === 'cd' || type === 'vinyle';

/**
 * Change le statut de lecture et tient les dates à jour :
 * - en cours : début = aujourd'hui, sauf lecture déjà commencée (relecture d'un livre lu ou abandonné : nouveau début) ;
 * - lu, abandonné : fin = aujourd'hui (le début reste tel quel) ;
 * - à lire, non renseigné : dates effacées.
 */
export function setReadingStatus(item, statut, date) {
  if (isMusic(item)) return item; // statuts masqués pour la musique (BRIEF.md § 3)
  const previous = item.lecture ?? {};
  let lecture;
  if (statut === 'en_cours') {
    const restart = !previous.debut || previous.statut === 'lu' || previous.statut === 'abandonne';
    lecture = { statut, debut: restart ? date : previous.debut, fin: null };
  } else if (statut === 'lu' || statut === 'abandonne') {
    lecture = { statut, debut: previous.debut ?? null, fin: date };
  } else {
    lecture = { statut: statut || null, debut: null, fin: null };
  }
  return { ...item, lecture };
}

/** Coche ou décoche un état JdR (cumulables entre eux et avec le statut de lecture). */
export function toggleRpgState(item, state) {
  if (!Object.hasOwn(RPG_STATE_LABELS, state)) throw new Error(`État JdR inconnu : ${state}`);
  const current = item.jdr?.etats ?? [];
  const etats = current.includes(state) ? current.filter((value) => value !== state) : [...current, state];
  // Ordre stable, celui des libellés.
  const ordered = Object.keys(RPG_STATE_LABELS).filter((value) => etats.includes(value));
  return { ...item, jdr: { ...item.jdr, etats: ordered } };
}

/** Wishlist → bibliothèque : date d'achat, prix payé facultatif (nombre ou null). */
export function markBought(item, date, prixPaye = null) {
  if (prixPaye != null && !(Number.isFinite(prixPaye) && prixPaye >= 0)) throw new Error('Prix payé illisible.');
  const manuel = { ...item.manuel, dateAchat: date };
  if (prixPaye != null) manuel.prixPaye = prixPaye;
  return { ...item, possession: 'possede', manuel };
}

const yearOf = (day) => (typeof day === 'string' && /^\d{4}/.test(day) ? Number(day.slice(0, 4)) : null);

/** Années pour lesquelles il y a quelque chose à dire, de la plus récente à la plus ancienne. */
export function statYears(items, currentYear) {
  const years = new Set([currentYear]);
  for (const { lecture, manuel, dates } of items) {
    for (const day of [lecture?.debut, lecture?.fin, manuel?.dateAchat, dates?.ajout]) {
      const year = yearOf(day);
      if (year) years.add(year);
    }
  }
  return [...years].sort((a, b) => b - a);
}

const countBy = (list, key) => list.reduce((counts, item) => {
  counts[key(item)] = (counts[key(item)] ?? 0) + 1;
  return counts;
}, {});

/** Bilan d'une année : lectures finies, commencées, abandonnées ; ajouts ; achats. État actuel de la pile et de la wishlist. */
export function yearStats(items, year) {
  const inYear = (day) => yearOf(day) === year;
  const books = items.filter((item) => !isMusic(item));
  const read = books.filter(({ lecture }) => lecture?.statut === 'lu' && inYear(lecture.fin));
  const bought = items.filter(({ manuel }) => inYear(manuel?.dateAchat));
  const months = Array(12).fill(0);
  for (const { lecture } of read) months[Number(lecture.fin.slice(5, 7)) - 1] += 1;
  return {
    year,
    lus: read.length,
    lusParType: countBy(read, ({ type }) => type),
    lusParMois: months,
    pages: read.reduce((sum, { meta }) => sum + (meta.pages ?? 0), 0),
    sansPages: read.filter(({ meta }) => !meta.pages).length,
    commences: books.filter(({ lecture }) => inYear(lecture?.debut)).length,
    abandonnes: books.filter(({ lecture }) => lecture?.statut === 'abandonne' && inYear(lecture.fin)).length,
    ajoutes: items.filter(({ dates }) => inYear(dates?.ajout)).length,
    achats: bought.length,
    depense: bought.reduce((sum, { manuel }) => sum + (manuel.prixPaye ?? 0), 0),
    achatsSansPrix: bought.filter(({ manuel }) => manuel.prixPaye == null).length,
    pile: books.filter(({ lecture, possession }) => lecture?.statut === 'pile' && possession === 'possede').length,
    enCours: books.filter(({ lecture }) => lecture?.statut === 'en_cours').length,
    wishlist: items.filter(({ possession }) => possession === 'wishlist').length,
    titresLus: read.sort((a, b) => b.lecture.fin.localeCompare(a.lecture.fin)),
  };
}
